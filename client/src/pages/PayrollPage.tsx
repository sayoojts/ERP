import { useState, useMemo } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Card, Button, Input, Label
} from "@/components/ui/custom-ui";
import {
  Plus, Trash2, ArrowLeft, Save, Printer, Upload, Calculator
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { registerRobotoFont } from "@/lib/pdf-utils";
import type { User } from "@shared/schema";

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function getDaysInMonth(month: number, year: number): number {
  return new Date(year, month, 0).getDate();
}

function numberToWords(num: number): string {
  if (num === 0) return "Zero";
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function convertGroup(n: number): string {
    if (n === 0) return "";
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
    return ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + convertGroup(n % 100) : "");
  }

  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const remainder = Math.floor(num % 1000);

  let result = "";
  if (crore > 0) result += convertGroup(crore) + " Crore ";
  if (lakh > 0) result += convertGroup(lakh) + " Lakh ";
  if (thousand > 0) result += convertGroup(thousand) + " Thousand ";
  if (remainder > 0) result += convertGroup(remainder);

  return result.trim();
}

interface PayrollComponentData {
  name: string;
  category: "LOP_CREDIT" | "FIXED_CREDIT" | "FIXED_DEDUCTION";
  monthlyAmount: number;
  calculatedAmount?: number;
}

const defaultEarnings: PayrollComponentData[] = [
  { name: "Basic", category: "LOP_CREDIT", monthlyAmount: 0 },
  { name: "House Rent Allowance", category: "LOP_CREDIT", monthlyAmount: 0 },
  { name: "LTA Allowance", category: "FIXED_CREDIT", monthlyAmount: 0 },
  { name: "Conveyance Allowance", category: "FIXED_CREDIT", monthlyAmount: 0 },
  { name: "Other Allowance", category: "FIXED_CREDIT", monthlyAmount: 0 },
];

const defaultDeductions: PayrollComponentData[] = [
  { name: "Income Tax", category: "FIXED_DEDUCTION", monthlyAmount: 0 },
  { name: "Provident Fund", category: "FIXED_DEDUCTION", monthlyAmount: 0 },
  { name: "Professional Tax", category: "FIXED_DEDUCTION", monthlyAmount: 0 },
];

type View = "list" | "ctc" | "run";

export default function PayrollPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [view, setView] = useState<View>("list");
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [components, setComponents] = useState<PayrollComponentData[]>([]);
  const [lopDays, setLopDays] = useState(0);
  const [monthDays, setMonthDays] = useState(() => getDaysInMonth(new Date().getMonth() + 1, new Date().getFullYear()));
  const [payDate, setPayDate] = useState("");

  const { data: allUsers = [] } = useQuery<User[]>({
    queryKey: ["/api/users"],
  });

  const employees = useMemo(() => allUsers.filter(u => !u.isAdmin), [allUsers]);

  const { data: payrollRecords = [] } = useQuery<any[]>({
    queryKey: ["/api/payroll/records", selectedMonth.toString(), selectedYear.toString()],
    queryFn: async () => {
      const res = await fetch(`/api/payroll/records?month=${selectedMonth}&year=${selectedYear}`, { credentials: "include" });
      return res.json();
    },
  });

  const selectedUser = useMemo(() => allUsers.find(u => u.id === selectedUserId), [allUsers, selectedUserId]);

  useEffect(() => {
    setMonthDays(getDaysInMonth(selectedMonth, selectedYear));
  }, [selectedMonth, selectedYear]);

  const paidDays = useMemo(() => Math.max(0, monthDays - lopDays), [monthDays, lopDays]);

  const calculatedComponents = useMemo(() => {
    const rawProration = monthDays > 0 ? (monthDays - lopDays) / monthDays : 1;
    const proration = Math.ceil(rawProration * 100) / 100;
    return components.map(c => {
      if (c.calculatedAmount !== undefined && c.calculatedAmount !== null) {
        return { ...c };
      }
      const monthly = c.monthlyAmount / 12;
      let calculated = monthly;
      if (c.category === "LOP_CREDIT") {
        calculated = Math.ceil(proration * monthly);
      }
      return { ...c, calculatedAmount: calculated };
    });
  }, [components, monthDays, lopDays]);

  const grossEarnings = useMemo(() => {
    return calculatedComponents
      .filter(c => c.category === "LOP_CREDIT" || c.category === "FIXED_CREDIT")
      .reduce((sum, c) => sum + (c.calculatedAmount ?? (c.monthlyAmount / 12)), 0);
  }, [calculatedComponents]);

  const totalDeductions = useMemo(() => {
    return calculatedComponents
      .filter(c => c.category === "FIXED_DEDUCTION")
      .reduce((sum, c) => sum + (c.calculatedAmount ?? (c.monthlyAmount / 12)), 0);
  }, [calculatedComponents]);

  const netPay = useMemo(() => grossEarnings - totalDeductions, [grossEarnings, totalDeductions]);

  const saveComponentsMutation = useMutation({
    mutationFn: async ({ userId, comps }: { userId: string; comps: PayrollComponentData[] }) => {
      const res = await apiRequest("PUT", `/api/payroll/components/${userId}`, comps);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "CTC components saved" });
      queryClient.invalidateQueries({ queryKey: ["/api/payroll/components"] });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to save", description: err.message, variant: "destructive" });
    },
  });

  const saveRecordMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await apiRequest("POST", "/api/payroll/record", data);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Payroll record saved" });
      queryClient.invalidateQueries({ queryKey: ["/api/payroll/records"] });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to save", description: err.message, variant: "destructive" });
    },
  });

  const publishMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await apiRequest("POST", "/api/payroll/publish", data);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Payslip published successfully" });
      queryClient.invalidateQueries({ queryKey: ["/api/payroll/records"] });
      queryClient.invalidateQueries({ queryKey: ["/api/payslips"] });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to publish", description: err.message, variant: "destructive" });
    },
  });

  const openCtcSetup = async (userId: string) => {
    setSelectedUserId(userId);
    try {
      const res = await fetch(`/api/payroll/components/${userId}`, { credentials: "include" });
      const data = await res.json();
      if (data.length > 0) {
        setComponents(data.map((c: any) => ({ name: c.name, category: c.category, monthlyAmount: c.monthlyAmount })));
      } else {
        setComponents([...defaultEarnings, ...defaultDeductions]);
      }
    } catch {
      setComponents([...defaultEarnings, ...defaultDeductions]);
    }
    setView("ctc");
  };

  const openPayrollRun = async (userId: string) => {
    setSelectedUserId(userId);
    try {
      const recordRes = await fetch(`/api/payroll/record/${userId}?month=${selectedMonth}&year=${selectedYear}`, { credentials: "include" });
      const record = await recordRes.json();

      if (record && record.id) {
        const parsed = JSON.parse(record.components);
        setComponents(parsed);
        setLopDays(record.lopDays);
        setMonthDays(record.daysInMonth);
        setPayDate(record.payDate || "");
      } else {
        const prevMonth = selectedMonth === 1 ? 12 : selectedMonth - 1;
        const prevYear = selectedMonth === 1 ? selectedYear - 1 : selectedYear;
        const prevRes = await fetch(`/api/payroll/record/${userId}?month=${prevMonth}&year=${prevYear}`, { credentials: "include" });
        const prevRecord = await prevRes.json();

        if (prevRecord && prevRecord.id) {
          const parsed = JSON.parse(prevRecord.components);
          setComponents(parsed);
        } else {
          const compRes = await fetch(`/api/payroll/components/${userId}`, { credentials: "include" });
          const compData = await compRes.json();
          if (compData.length > 0) {
            setComponents(compData.map((c: any) => ({ name: c.name, category: c.category, monthlyAmount: c.monthlyAmount })));
          } else {
            setComponents([...defaultEarnings, ...defaultDeductions]);
          }
        }
        setLopDays(0);
        setPayDate("");
      }
    } catch {
      setComponents([...defaultEarnings, ...defaultDeductions]);
      setLopDays(0);
      setPayDate("");
    }
    setView("run");
  };

  const handleSaveCtc = () => {
    if (!selectedUserId) return;
    saveComponentsMutation.mutate({ userId: selectedUserId, comps: components });
  };

  const handleSaveRecord = () => {
    if (!selectedUserId) return;
    saveRecordMutation.mutate({
      userId: selectedUserId,
      month: selectedMonth.toString(),
      year: selectedYear.toString(),
      lopDays,
      daysInMonth: monthDays,
      paidDays,
      payDate,
      components: JSON.stringify(calculatedComponents),
      grossEarnings,
      totalDeductions,
      netPay,
    });
  };

  const formatPayDate = (date: string): string => {
    if (!date) return "NA";
    const parts = date.split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return date;
  };

  const generatePayslipPDF = (download: boolean = true): string => {
    if (!selectedUser) return "";

    const doc = new jsPDF();
    registerRobotoFont(doc);
    doc.setFont("Roboto", "normal");
    const margin = 14;
    const pageWidth = doc.internal.pageSize.getWidth();
    const contentWidth = pageWidth - margin * 2;

    const darkColor: [number, number, number] = [30, 30, 30];
    const mutedColor: [number, number, number] = [100, 100, 100];
    const lineColor: [number, number, number] = [200, 200, 200];
    const greenColor: [number, number, number] = [76, 175, 80];
    const lightGreenBg: [number, number, number] = [232, 245, 233];
    const fs = 9;

    let y = margin;

    doc.setFont("Roboto", "bold");
    doc.setFontSize(14);
    doc.setTextColor(...darkColor);
    doc.text("STEPWISE IT CONSULTANCY LLP", margin, y + 8);
    doc.setFont("Roboto", "normal");
    doc.setFontSize(fs);
    doc.setTextColor(...mutedColor);
    doc.text("Unit 101, Oxford Towers 139, HAL Old Airport Rd, Kodihalli Bengaluru Karnataka", margin, y + 15);
    doc.text("560008 India", margin, y + 20);

    doc.setFont("Roboto", "normal");
    doc.setFontSize(fs);
    doc.setTextColor(...mutedColor);
    doc.text("Payslip For the Month", pageWidth - margin, y + 8, { align: "right" });
    doc.setFont("Roboto", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...darkColor);
    doc.text(`${monthNames[selectedMonth - 1]} ${selectedYear}`, pageWidth - margin, y + 16, { align: "right" });

    y = 36;
    const summaryBoxY = y;
    const summaryBoxH = 52;
    doc.setDrawColor(...lineColor);
    doc.roundedRect(margin, summaryBoxY, contentWidth, summaryBoxH, 2, 2, "S");

    y += 10;
    doc.setFont("Roboto", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...darkColor);
    doc.text("EMPLOYEE SUMMARY", margin + 6, y);

    y += 10;
    doc.setFont("Roboto", "normal");
    doc.setFontSize(fs);

    const col1 = margin + 6;
    const col1Val = margin + 48;
    const fullName = `${selectedUser.firstName || ""} ${selectedUser.lastName || ""}`.trim() || "NA";

    doc.setTextColor(...mutedColor);
    doc.text("Employee Name", col1, y);
    doc.setTextColor(...darkColor);
    doc.text(`:  ${fullName}`, col1Val, y);

    const netPayBoxX = pageWidth - margin - 62;
    const netPayBoxY = summaryBoxY + 3;
    const netPayBoxW = 56;
    const netPayTopH = 24;
    const netPayBottomH = 22;
    const netPayTotalH = netPayTopH + netPayBottomH;

    doc.setFillColor(...lightGreenBg);
    doc.roundedRect(netPayBoxX, netPayBoxY, netPayBoxW, netPayTopH, 2, 0, "F");

    doc.setDrawColor(...lineColor);
    doc.roundedRect(netPayBoxX, netPayBoxY, netPayBoxW, netPayTotalH, 2, 2, "S");

    doc.setDrawColor(...greenColor);
    doc.setLineWidth(1.8);
    doc.line(netPayBoxX + 1, netPayBoxY + 3, netPayBoxX + 1, netPayBoxY + netPayTopH - 3);
    doc.setLineWidth(0.2);

    const netPayFormatted = `₹${Math.round(netPay).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
    doc.setFont("Roboto", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...darkColor);
    doc.text(netPayFormatted, netPayBoxX + 5, netPayBoxY + 10);
    doc.setFont("Roboto", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...greenColor);
    doc.text("Total Net Pay", netPayBoxX + 5, netPayBoxY + 17);

    const dashY = netPayBoxY + netPayTopH;
    doc.setDrawColor(200, 200, 200);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(netPayBoxX + 4, dashY, netPayBoxX + netPayBoxW - 4, dashY);
    doc.setLineDashPattern([], 0);

    const pdLabelX = netPayBoxX + 5;
    const pdColonX = netPayBoxX + 38;
    doc.setFont("Roboto", "normal");
    doc.setFontSize(fs);
    doc.setTextColor(...mutedColor);
    doc.text("Paid Days", pdLabelX, dashY + 8);
    doc.setTextColor(...darkColor);
    doc.text(`:  ${paidDays}`, pdColonX, dashY + 8);

    doc.setTextColor(...mutedColor);
    doc.text("LOP Days", pdLabelX, dashY + 16);
    doc.setTextColor(...darkColor);
    doc.text(`:  ${lopDays}`, pdColonX, dashY + 16);

    doc.setFont("Roboto", "normal");
    doc.setFontSize(fs);
    y += 8;
    doc.setTextColor(...mutedColor);
    doc.text("Employee ID", col1, y);
    doc.setTextColor(...darkColor);
    doc.text(`:  ${selectedUser.employeeId || "NA"}`, col1Val, y);

    y += 8;
    doc.setTextColor(...mutedColor);
    doc.text("Pay Period", col1, y);
    doc.setTextColor(...darkColor);
    doc.text(`:  ${monthNames[selectedMonth - 1]} ${selectedYear}`, col1Val, y);

    y += 8;
    doc.setTextColor(...mutedColor);
    doc.text("Pay Date", col1, y);
    doc.setTextColor(...darkColor);
    doc.text(`:  ${formatPayDate(payDate)}`, col1Val, y);

    y = summaryBoxY + summaryBoxH + 4;

    doc.setDrawColor(180, 180, 180);
    doc.setLineDashPattern([1, 1], 0);
    doc.line(margin, y, pageWidth - margin, y);
    doc.setLineDashPattern([], 0);

    y += 8;
    const col2 = pageWidth / 2 + 5;
    const col2Val = pageWidth / 2 + 48;

    doc.setFont("Roboto", "normal");
    doc.setFontSize(fs);
    doc.setTextColor(...mutedColor);
    doc.text("Designation", col1, y);
    doc.setTextColor(...darkColor);
    doc.text(`:  ${selectedUser.designation || "NA"}`, col1Val, y);

    doc.setTextColor(...mutedColor);
    doc.text("Department", col2, y);
    doc.setTextColor(...darkColor);
    doc.text(`:  ${selectedUser.department || "NA"}`, col2Val, y);

    y += 8;
    doc.setTextColor(...mutedColor);
    doc.text("UAN NO.", col1, y);
    doc.setTextColor(...darkColor);
    doc.text(`:  ${selectedUser.uan || "NA"}`, col1Val, y);

    doc.setTextColor(...mutedColor);
    doc.text("Date of Joining", col2, y);
    doc.setTextColor(...darkColor);
    doc.text(`:  ${selectedUser.dateOfJoining || "NA"}`, col2Val, y);

    y += 12;

    const earnings = calculatedComponents.filter(c => c.category === "LOP_CREDIT" || c.category === "FIXED_CREDIT");
    const deductions = calculatedComponents.filter(c => c.category === "FIXED_DEDUCTION");

    const maxRows = Math.max(earnings.length, deductions.length);
    const halfWidth = contentWidth / 2;

    doc.setDrawColor(...lineColor);
    doc.roundedRect(margin, y, contentWidth, 10 + maxRows * 8 + 14, 2, 2, "S");

    doc.setFont("Roboto", "bold");
    doc.setFontSize(fs);
    doc.setTextColor(...mutedColor);
    doc.text("EARNINGS", margin + 4, y + 7);
    doc.text("AMOUNT", margin + halfWidth - 8, y + 7, { align: "right" });
    doc.text("DEDUCTIONS", margin + halfWidth + 8, y + 7);
    doc.text("AMOUNT", pageWidth - margin - 4, y + 7, { align: "right" });

    doc.setDrawColor(...lineColor);
    doc.line(margin + halfWidth, y, margin + halfWidth, y + 10 + maxRows * 8 + 14);

    y += 10;
    doc.setDrawColor(...lineColor);
    doc.line(margin, y, pageWidth - margin, y);

    y += 2;
    doc.setFont("Roboto", "normal");
    doc.setFontSize(fs);

    for (let i = 0; i < maxRows; i++) {
      const rowY = y + i * 8;

      if (earnings[i]) {
        doc.setTextColor(...darkColor);
        doc.text(earnings[i].name, margin + 4, rowY + 6);
        const amt = `₹${(earnings[i].calculatedAmount ?? (earnings[i].monthlyAmount / 12)).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
        doc.text(amt, margin + halfWidth - 8, rowY + 6, { align: "right" });
      }

      if (deductions[i]) {
        doc.setTextColor(...darkColor);
        doc.text(deductions[i].name, margin + halfWidth + 8, rowY + 6);
        const amt = `₹${(deductions[i].calculatedAmount ?? (deductions[i].monthlyAmount / 12)).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
        doc.text(amt, pageWidth - margin - 4, rowY + 6, { align: "right" });
      }
    }

    y += maxRows * 8 + 4;

    doc.setDrawColor(...lineColor);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;

    doc.setFont("Roboto", "bold");
    doc.setFontSize(fs);
    doc.setTextColor(...darkColor);
    doc.text("Gross Earnings", margin + 4, y);
    doc.text(`₹${grossEarnings.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, margin + halfWidth - 8, y, { align: "right" });
    doc.text("Total Deductions", margin + halfWidth + 8, y);
    doc.text(`₹${totalDeductions.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, pageWidth - margin - 4, y, { align: "right" });

    y += 14;

    doc.setFillColor(...lightGreenBg);
    doc.roundedRect(margin, y, contentWidth, 18, 2, 2, "F");
    doc.setDrawColor(...greenColor);
    doc.setLineWidth(1);
    doc.line(margin, y + 2, margin, y + 16);
    doc.setLineWidth(0.2);

    doc.setFont("Roboto", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...darkColor);
    doc.text("TOTAL NET PAYABLE", margin + 6, y + 8);
    doc.setFont("Roboto", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...mutedColor);
    doc.text("Gross Earnings - Total Deductions", margin + 6, y + 14);
    doc.setFont("Roboto", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...darkColor);
    doc.text(`₹${Math.round(netPay).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, pageWidth - margin - 6, y + 11, { align: "right" });

    y += 26;
    doc.setFont("Roboto", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...mutedColor);
    const amountWords = `Amount In Words : Indian Rupee ${numberToWords(Math.round(netPay))} Only`;
    doc.text(amountWords, pageWidth / 2, y, { align: "center" });

    y += 16;
    doc.setDrawColor(...lineColor);
    doc.line(margin + 30, y, pageWidth - margin - 30, y);
    y += 8;
    doc.setTextColor(...mutedColor);
    doc.setFontSize(8);
    doc.text("-- This is a system-generated document. --", pageWidth / 2, y, { align: "center" });

    y += 14;
    doc.setFontSize(8);
    doc.setFont("Roboto", "bold");
    doc.setTextColor(...mutedColor);
    doc.text("Powered by", pageWidth / 2 - 22, y);
    doc.setTextColor(...darkColor);
    doc.text("Stepwise Payroll System", pageWidth / 2, y);

    if (download) {
      const fileName = `Payslip_${selectedUser.employeeId || selectedUser.firstName}_${monthShort[selectedMonth - 1]}${selectedYear}.pdf`;
      doc.save(fileName);
      return "";
    } else {
      return doc.output("datauristring").split(",")[1];
    }
  };

  const handlePrint = () => {
    generatePayslipPDF(true);
  };

  const handlePublish = async () => {
    if (!selectedUserId || !selectedUser) return;

    handleSaveRecord();

    const base64 = generatePayslipPDF(false);
    const monthLabel = `${monthShort[selectedMonth - 1]}${selectedYear}`;
    const fileName = `Payslip_${selectedUser.employeeId || selectedUser.firstName}_${monthLabel}.pdf`;

    publishMutation.mutate({
      userId: selectedUserId,
      month: selectedMonth.toString(),
      year: selectedYear.toString(),
      title: `Payslip - ${monthNames[selectedMonth - 1]} ${selectedYear}`,
      fileName,
      fileData: base64,
      mimeType: "application/pdf",
    });
  };

  const employeeRecordMap = useMemo(() => {
    const map: Record<string, any> = {};
    payrollRecords.forEach((r: any) => { map[r.userId] = r; });
    return map;
  }, [payrollRecords]);

  if (!user?.isAdmin) return null;

  if (view === "ctc" && selectedUser) {
    const earningComps = components.filter(c => c.category === "LOP_CREDIT" || c.category === "FIXED_CREDIT");
    const deductionComps = components.filter(c => c.category === "FIXED_DEDUCTION");
    const totalMonthly = components.reduce((s, c) => s + c.monthlyAmount, 0);

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            onClick={() => { setView("list"); setSelectedUserId(null); }}
            className="h-9 w-9 p-0"
            data-testid="button-back-from-ctc"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h2 className="text-2xl font-bold" data-testid="text-ctc-title">CTC Setup - {selectedUser.firstName} {selectedUser.lastName}</h2>
            <p className="text-muted-foreground text-sm">Employee ID: {selectedUser.employeeId || "NA"}</p>
          </div>
        </div>

        <Card className="p-6 space-y-4">
          <h3 className="font-semibold text-base">Earnings (Credits)</h3>
          <div className="space-y-3">
            {earningComps.map((c, idx) => {
              const globalIdx = components.findIndex(x => x === c);
              return (
                <div key={idx} className="grid grid-cols-12 gap-3 items-center">
                  <div className="col-span-4">
                    <Input
                      value={c.name}
                      onChange={e => {
                        const updated = [...components];
                        updated[globalIdx] = { ...updated[globalIdx], name: e.target.value };
                        setComponents(updated);
                      }}
                      placeholder="Component name"
                      data-testid={`input-earning-name-${idx}`}
                    />
                  </div>
                  <div className="col-span-3">
                    <select
                      value={c.category}
                      onChange={e => {
                        const updated = [...components];
                        updated[globalIdx] = { ...updated[globalIdx], category: e.target.value as any };
                        setComponents(updated);
                      }}
                      className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
                      data-testid={`select-earning-category-${idx}`}
                    >
                      <option value="LOP_CREDIT">LOP Dependent</option>
                      <option value="FIXED_CREDIT">Fixed</option>
                    </select>
                  </div>
                  <div className="col-span-3">
                    <Input
                      type="number"
                      value={c.monthlyAmount}
                      onChange={e => {
                        const updated = [...components];
                        updated[globalIdx] = { ...updated[globalIdx], monthlyAmount: Number(e.target.value) };
                        setComponents(updated);
                      }}
                      placeholder="Annual amount"
                      data-testid={`input-earning-amount-${idx}`}
                    />
                  </div>
                  <div className="col-span-2 flex gap-1">
                    <Button
                      variant="ghost"
                      className="h-9 w-9 p-0 text-destructive"
                      onClick={() => setComponents(components.filter((_, i) => i !== globalIdx))}
                      data-testid={`button-remove-earning-${idx}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => setComponents([...components, { name: "", category: "FIXED_CREDIT", monthlyAmount: 0 }])}
              data-testid="button-add-earning"
            >
              <Plus className="w-4 h-4" /> Add Earning
            </Button>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h3 className="font-semibold text-base">Deductions</h3>
          <div className="space-y-3">
            {deductionComps.map((c, idx) => {
              const globalIdx = components.findIndex(x => x === c);
              return (
                <div key={idx} className="grid grid-cols-12 gap-3 items-center">
                  <div className="col-span-5">
                    <Input
                      value={c.name}
                      onChange={e => {
                        const updated = [...components];
                        updated[globalIdx] = { ...updated[globalIdx], name: e.target.value };
                        setComponents(updated);
                      }}
                      placeholder="Deduction name"
                      data-testid={`input-deduction-name-${idx}`}
                    />
                  </div>
                  <div className="col-span-5">
                    <Input
                      type="number"
                      value={c.monthlyAmount}
                      onChange={e => {
                        const updated = [...components];
                        updated[globalIdx] = { ...updated[globalIdx], monthlyAmount: Number(e.target.value) };
                        setComponents(updated);
                      }}
                      placeholder="Annual amount"
                      data-testid={`input-deduction-amount-${idx}`}
                    />
                  </div>
                  <div className="col-span-2">
                    <Button
                      variant="ghost"
                      className="h-9 w-9 p-0 text-destructive"
                      onClick={() => setComponents(components.filter((_, i) => i !== globalIdx))}
                      data-testid={`button-remove-deduction-${idx}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => setComponents([...components, { name: "", category: "FIXED_DEDUCTION", monthlyAmount: 0 }])}
              data-testid="button-add-deduction"
            >
              <Plus className="w-4 h-4" /> Add Deduction
            </Button>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="text-sm text-muted-foreground">
              Annual CTC: <span className="font-bold text-foreground text-base">₹{totalMonthly.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
              <span className="ml-4">Monthly: <span className="font-bold text-foreground">₹{(totalMonthly / 12).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></span>
            </div>
            <Button
              onClick={handleSaveCtc}
              disabled={saveComponentsMutation.isPending}
              className="gap-2"
              data-testid="button-save-ctc"
            >
              <Save className="w-4 h-4" />
              {saveComponentsMutation.isPending ? "Saving..." : "Save CTC"}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const updateComponentAt = (globalIdx: number, updates: Partial<PayrollComponentData & { _adhoc?: boolean }>) => {
    setComponents(prev => prev.map((c, i) => i === globalIdx ? { ...c, ...updates } : c));
  };

  const removeComponentAt = (globalIdx: number) => {
    setComponents(prev => prev.filter((_, i) => i !== globalIdx));
  };

  if (view === "run" && selectedUser) {
    const earningIndices: number[] = [];
    const deductionIndices: number[] = [];
    calculatedComponents.forEach((c, i) => {
      if (c.category === "LOP_CREDIT" || c.category === "FIXED_CREDIT") earningIndices.push(i);
      else if (c.category === "FIXED_DEDUCTION") deductionIndices.push(i);
    });

    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            onClick={() => { setView("list"); setSelectedUserId(null); }}
            className="h-9 w-9 p-0"
            data-testid="button-back-from-run"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h2 className="text-2xl font-bold" data-testid="text-run-title">
              Payroll - {selectedUser.firstName} {selectedUser.lastName}
            </h2>
            <p className="text-muted-foreground text-sm">
              {monthNames[selectedMonth - 1]} {selectedYear} | Employee ID: {selectedUser.employeeId || "NA"}
            </p>
          </div>
        </div>

        <Card className="p-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="space-y-2">
              <Label>Month Days</Label>
              <Input
                type="number"
                min={1}
                max={31}
                value={monthDays}
                onChange={e => {
                  const val = Math.min(31, Math.max(1, Number(e.target.value)));
                  setMonthDays(val);
                  setLopDays(prev => Math.min(prev, val));
                  setComponents(prev => prev.map(c =>
                    c.category === "LOP_CREDIT"
                      ? { ...c, calculatedAmount: undefined as any }
                      : c
                  ));
                }}
                data-testid="input-days-in-month"
              />
            </div>
            <div className="space-y-2">
              <Label>LOP Days</Label>
              <Input
                type="number"
                min={0}
                max={monthDays}
                value={lopDays}
                onChange={e => {
                  const newLop = Math.min(monthDays, Math.max(0, Number(e.target.value)));
                  setLopDays(newLop);
                  setComponents(prev => prev.map(c =>
                    c.category === "LOP_CREDIT"
                      ? { ...c, calculatedAmount: undefined as any }
                      : c
                  ));
                }}
                data-testid="input-lop-days"
              />
            </div>
            <div className="space-y-2">
              <Label>Paid Days</Label>
              <Input value={paidDays} disabled data-testid="input-paid-days" />
            </div>
            <div className="space-y-2">
              <Label>Pay Date</Label>
              <Input
                type="date"
                value={payDate}
                onChange={e => setPayDate(e.target.value)}
                data-testid="input-pay-date"
              />
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="p-6 space-y-4">
            <h3 className="font-semibold text-base">Earnings</h3>
            <div className="space-y-3">
              {earningIndices.map((gi, idx) => {
                const c = calculatedComponents[gi];
                return (
                  <div key={gi} className="flex items-center gap-3">
                    {(c as any)._adhoc ? (
                      <Input
                        value={c.name}
                        onChange={e => updateComponentAt(gi, { name: e.target.value })}
                        placeholder="Item name"
                        className="flex-1 min-w-0"
                        data-testid={`input-run-earning-name-${idx}`}
                      />
                    ) : (
                      <>
                        <span className="text-sm flex-1 min-w-0 truncate">{c.name}</span>
                        <span className="text-xs text-muted-foreground whitespace-nowrap">
                          {c.category === "LOP_CREDIT" ? "(LOP)" : "(Fixed)"}
                        </span>
                      </>
                    )}
                    <Input
                      type="number"
                      className="w-32"
                      value={c.calculatedAmount ?? (c.monthlyAmount / 12)}
                      onChange={e => updateComponentAt(gi, { calculatedAmount: Number(e.target.value) })}
                      data-testid={`input-run-earning-${idx}`}
                    />
                    {(c as any)._adhoc && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => removeComponentAt(gi)}
                        data-testid={`button-remove-run-earning-${idx}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                );
              })}
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => {
                  setComponents(prev => [...prev, { name: "", category: "FIXED_CREDIT", monthlyAmount: 0, calculatedAmount: 0, _adhoc: true } as any]);
                }}
                data-testid="button-add-run-earning"
              >
                <Plus className="w-4 h-4" /> Add Earning
              </Button>
              <div className="flex items-center justify-between pt-2 border-t font-semibold">
                <span>Gross Earnings</span>
                <span data-testid="text-gross-earnings">₹{grossEarnings.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h3 className="font-semibold text-base">Deductions</h3>
            <div className="space-y-3">
              {deductionIndices.map((gi, idx) => {
                const c = calculatedComponents[gi];
                return (
                  <div key={gi} className="flex items-center gap-3">
                    {(c as any)._adhoc ? (
                      <Input
                        value={c.name}
                        onChange={e => updateComponentAt(gi, { name: e.target.value })}
                        placeholder="Item name"
                        className="flex-1 min-w-0"
                        data-testid={`input-run-deduction-name-${idx}`}
                      />
                    ) : (
                      <span className="text-sm flex-1 min-w-0 truncate">{c.name}</span>
                    )}
                    <Input
                      type="number"
                      className="w-32"
                      value={c.calculatedAmount ?? (c.monthlyAmount / 12)}
                      onChange={e => updateComponentAt(gi, { calculatedAmount: Number(e.target.value) })}
                      data-testid={`input-run-deduction-${idx}`}
                    />
                    {(c as any)._adhoc && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => removeComponentAt(gi)}
                        data-testid={`button-remove-run-deduction-${idx}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                );
              })}
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => {
                  setComponents(prev => [...prev, { name: "", category: "FIXED_DEDUCTION", monthlyAmount: 0, calculatedAmount: 0, _adhoc: true } as any]);
                }}
                data-testid="button-add-run-deduction"
              >
                <Plus className="w-4 h-4" /> Add Deduction
              </Button>
              <div className="flex items-center justify-between pt-2 border-t font-semibold">
                <span>Total Deductions</span>
                <span data-testid="text-total-deductions">₹{totalDeductions.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </Card>
        </div>

        <Card className="p-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <span className="text-sm text-muted-foreground">Net Pay: </span>
              <span className="text-xl font-bold" data-testid="text-net-pay">₹{netPay.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={handleSaveRecord}
                disabled={saveRecordMutation.isPending}
                className="gap-2"
                data-testid="button-save-payroll"
              >
                <Save className="w-4 h-4" />
                {saveRecordMutation.isPending ? "Saving..." : "Save"}
              </Button>
              <Button
                variant="outline"
                onClick={handlePrint}
                className="gap-2"
                data-testid="button-print-payslip"
              >
                <Printer className="w-4 h-4" />
                Print Payslip
              </Button>
              <Button
                onClick={handlePublish}
                disabled={publishMutation.isPending}
                className="gap-2"
                data-testid="button-publish-payslip"
              >
                <Upload className="w-4 h-4" />
                {publishMutation.isPending ? "Publishing..." : "Publish Payslip"}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  // List view
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold" data-testid="text-payroll-title">Payroll</h2>
        <p className="text-muted-foreground text-sm">Manage employee payroll and generate payslips.</p>
      </div>

      <Card className="p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-md">
          <div className="space-y-2">
            <Label className="text-sm">Month</Label>
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(Number(e.target.value))}
              className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
              data-testid="select-payroll-month"
            >
              {monthNames.map((m, i) => (
                <option key={i} value={i + 1}>{m}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label className="text-sm">Year</Label>
            <Input
              type="number"
              value={selectedYear}
              onChange={e => setSelectedYear(Number(e.target.value))}
              data-testid="input-payroll-year"
            />
          </div>
        </div>

        {employees.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4" data-testid="text-no-employees">
            No employees found. Add employees in the Admin Panel first.
          </p>
        ) : (
          <div className="border rounded-md overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left py-3 px-4 font-medium">Employee</th>
                  <th className="text-right py-3 px-4 font-medium hidden sm:table-cell">Net Pay</th>
                  <th className="text-center py-3 px-4 font-medium">Status</th>
                  <th className="text-right py-3 px-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {employees.map(emp => {
                  const record = employeeRecordMap[emp.id];
                  return (
                    <tr key={emp.id} className="border-b last:border-b-0" data-testid={`row-payroll-${emp.id}`}>
                      <td className="py-3 px-4">
                        <p className="font-medium" data-testid={`text-employee-name-${emp.id}`}>
                          {emp.firstName} {emp.lastName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {emp.employeeId || "NA"}{emp.designation ? ` | ${emp.designation}` : ""}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right hidden sm:table-cell font-medium" data-testid={`text-net-pay-${emp.id}`}>
                        {record ? `₹${Number(record.netPay).toLocaleString("en-IN", { minimumFractionDigits: 2 })}` : "-"}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {record?.published ? (
                          <span className="text-xs px-2 py-1 rounded-md bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" data-testid={`badge-status-${emp.id}`}>
                            Published
                          </span>
                        ) : record ? (
                          <span className="text-xs px-2 py-1 rounded-md bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400" data-testid={`badge-status-${emp.id}`}>
                            Draft
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground" data-testid={`badge-status-${emp.id}`}>
                            Not Started
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="outline"
                            className="gap-1 text-xs"
                            onClick={() => openCtcSetup(emp.id)}
                            data-testid={`button-ctc-setup-${emp.id}`}
                          >
                            <Calculator className="w-3.5 h-3.5" /> CTC
                          </Button>
                          <Button
                            className="gap-1 text-xs"
                            onClick={() => openPayrollRun(emp.id)}
                            data-testid={`button-run-payroll-${emp.id}`}
                          >
                            Run Payroll
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
