import { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Card, Button, Dialog, DialogContent, DialogHeader, DialogTitle,
  Input, Label
} from "@/components/ui/custom-ui";
import {
  Plus, Trash2, ArrowLeft, Save, Printer, Upload, Users, Calculator,
  ChevronDown
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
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

  const daysInMonth = useMemo(() => getDaysInMonth(selectedMonth, selectedYear), [selectedMonth, selectedYear]);
  const paidDays = useMemo(() => Math.max(0, daysInMonth - lopDays), [daysInMonth, lopDays]);

  const calculatedComponents = useMemo(() => {
    return components.map(c => {
      let calculated = c.monthlyAmount;
      if (c.category === "LOP_CREDIT") {
        calculated = c.monthlyAmount * (daysInMonth - lopDays) / daysInMonth;
      }
      return { ...c, calculatedAmount: Math.round(calculated * 100) / 100 };
    });
  }, [components, daysInMonth, lopDays]);

  const grossEarnings = useMemo(() => {
    return calculatedComponents
      .filter(c => c.category === "LOP_CREDIT" || c.category === "FIXED_CREDIT")
      .reduce((sum, c) => sum + (c.calculatedAmount ?? c.monthlyAmount), 0);
  }, [calculatedComponents]);

  const totalDeductions = useMemo(() => {
    return calculatedComponents
      .filter(c => c.category === "FIXED_DEDUCTION")
      .reduce((sum, c) => sum + (c.calculatedAmount ?? c.monthlyAmount), 0);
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
      daysInMonth,
      paidDays,
      payDate,
      components: JSON.stringify(calculatedComponents),
      grossEarnings,
      totalDeductions,
      netPay,
    });
  };

  const generatePayslipPDF = (download: boolean = true): string => {
    if (!selectedUser) return "";

    const doc = new jsPDF();
    const margin = 14;
    const pageWidth = doc.internal.pageSize.getWidth();
    const contentWidth = pageWidth - margin * 2;

    const primaryColor: [number, number, number] = [41, 98, 255];
    const darkColor: [number, number, number] = [30, 30, 30];
    const mutedColor: [number, number, number] = [100, 100, 100];
    const lightBg: [number, number, number] = [245, 247, 250];

    let y = margin;

    doc.setFillColor(...primaryColor);
    doc.rect(0, 0, pageWidth, 38, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("STEPWISE IT CONSULTANCY LLP", margin, y + 10);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text("Unit 101, Oxford Towers 139, HAL Old Airport Rd, Kodihalli Bengaluru Karnataka", margin, y + 17);
    doc.text("560008 India", margin, y + 22);

    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text("Payslip For the Month", pageWidth - margin, y + 10, { align: "right" });
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`${monthNames[selectedMonth - 1]} ${selectedYear}`, pageWidth - margin, y + 17, { align: "right" });

    y = 46;

    doc.setFillColor(...lightBg);
    doc.roundedRect(margin, y, contentWidth, 48, 2, 2, "F");

    doc.setTextColor(...darkColor);
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.text("EMPLOYEE SUMMARY", margin + 5, y + 9);

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...mutedColor);

    const col1 = margin + 5;
    const col1Val = margin + 48;
    const col2 = pageWidth / 2 + 10;
    const col2Val = pageWidth / 2 + 46;

    let sy = y + 18;
    doc.text("Employee Name", col1, sy);
    doc.setTextColor(...darkColor);
    doc.setFont("helvetica", "bold");
    doc.text(`: ${selectedUser.firstName || "NA"}`, col1Val, sy);

    doc.setFont("helvetica", "normal");
    doc.setTextColor(...mutedColor);
    doc.text("Employee ID", col1, sy + 7);
    doc.setTextColor(...darkColor);
    doc.text(`: ${selectedUser.employeeId || "NA"}`, col1Val, sy + 7);

    doc.setTextColor(...mutedColor);
    doc.text("Pay Period", col1, sy + 14);
    doc.setTextColor(...darkColor);
    doc.text(`: ${monthNames[selectedMonth - 1]} ${selectedYear}`, col1Val, sy + 14);

    doc.setTextColor(...mutedColor);
    doc.text("Pay Date", col1, sy + 21);
    doc.setTextColor(...darkColor);
    doc.text(`: ${payDate || "NA"}`, col1Val, sy + 21);

    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...primaryColor);
    const netPayFormatted = `Rs.${Math.round(netPay).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
    doc.text(netPayFormatted, pageWidth - margin - 5, sy, { align: "right" });
    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...mutedColor);
    doc.text("Total Net Pay", pageWidth - margin - 5, sy + 5, { align: "right" });

    doc.setFontSize(9);
    doc.text("Paid Days", col2, sy + 14);
    doc.setTextColor(...darkColor);
    doc.text(`: ${paidDays}`, col2Val, sy + 14);

    doc.setTextColor(...mutedColor);
    doc.text("LOP Days", col2, sy + 21);
    doc.setTextColor(...darkColor);
    doc.text(`: ${lopDays}`, col2Val, sy + 21);

    y = 100;

    doc.setFillColor(...lightBg);
    doc.roundedRect(margin, y, contentWidth, 18, 2, 2, "F");
    doc.setFontSize(9);
    doc.setTextColor(...mutedColor);

    doc.text("Designation", col1, y + 8);
    doc.setTextColor(...darkColor);
    doc.text(`: ${selectedUser.designation || "NA"}`, col1Val, y + 8);

    doc.setTextColor(...mutedColor);
    doc.text("UAN NO.", col2, y + 8);
    doc.setTextColor(...darkColor);
    doc.text(`: ${selectedUser.uan || "NA"}`, col2Val, y + 8);

    doc.setTextColor(...mutedColor);
    doc.text("Date of Joining", col1, y + 14);
    doc.setTextColor(...darkColor);
    doc.text(`: ${selectedUser.dateOfJoining || "NA"}`, col1Val, y + 14);

    y = 124;

    const earnings = calculatedComponents.filter(c => c.category === "LOP_CREDIT" || c.category === "FIXED_CREDIT");
    const deductions = calculatedComponents.filter(c => c.category === "FIXED_DEDUCTION");

    const maxRows = Math.max(earnings.length, deductions.length);

    doc.setFillColor(...primaryColor);
    doc.rect(margin, y, contentWidth, 8, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold");
    doc.text("EARNINGS", margin + 5, y + 6);
    doc.text("AMOUNT", margin + contentWidth / 2 - 15, y + 6, { align: "right" });
    doc.text("DEDUCTIONS", margin + contentWidth / 2 + 5, y + 6);
    doc.text("AMOUNT", pageWidth - margin - 5, y + 6, { align: "right" });

    y += 10;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...darkColor);
    doc.setFontSize(9);

    for (let i = 0; i < maxRows; i++) {
      const rowY = y + i * 8;

      if (i % 2 === 0) {
        doc.setFillColor(250, 250, 252);
        doc.rect(margin, rowY - 2, contentWidth, 8, "F");
      }

      if (earnings[i]) {
        doc.setTextColor(...darkColor);
        doc.text(earnings[i].name, margin + 5, rowY + 4);
        const amt = `Rs.${(earnings[i].calculatedAmount ?? earnings[i].monthlyAmount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
        doc.text(amt, margin + contentWidth / 2 - 15, rowY + 4, { align: "right" });
      }

      if (deductions[i]) {
        doc.setTextColor(...darkColor);
        doc.text(deductions[i].name, margin + contentWidth / 2 + 5, rowY + 4);
        const amt = `Rs.${(deductions[i].calculatedAmount ?? deductions[i].monthlyAmount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
        doc.text(amt, pageWidth - margin - 5, rowY + 4, { align: "right" });
      }
    }

    y += maxRows * 8 + 4;

    doc.setDrawColor(200, 200, 200);
    doc.line(margin, y, pageWidth - margin, y);
    y += 4;

    doc.setFont("helvetica", "bold");
    doc.setTextColor(...darkColor);
    doc.text("Gross Earnings", margin + 5, y + 4);
    doc.text(`Rs.${grossEarnings.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, margin + contentWidth / 2 - 15, y + 4, { align: "right" });
    doc.text("Total Deductions", margin + contentWidth / 2 + 5, y + 4);
    doc.text(`Rs.${totalDeductions.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, pageWidth - margin - 5, y + 4, { align: "right" });

    y += 14;

    doc.setFillColor(...primaryColor);
    doc.roundedRect(margin, y, contentWidth, 16, 2, 2, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("TOTAL NET PAYABLE", margin + 5, y + 7);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text("Gross Earnings - Total Deductions", margin + 5, y + 13);
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text(`Rs.${Math.round(netPay).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, pageWidth - margin - 5, y + 11, { align: "right" });

    y += 24;

    doc.setTextColor(...mutedColor);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    const amountWords = `Amount In Words : Indian Rupee ${numberToWords(Math.round(netPay))} Only`;
    doc.text(amountWords, pageWidth / 2, y, { align: "center" });

    y += 14;
    doc.setDrawColor(220, 220, 220);
    doc.line(margin + 30, y, pageWidth - margin - 30, y);
    y += 8;
    doc.setTextColor(...mutedColor);
    doc.setFontSize(8);
    doc.text("-- This is a system-generated document. --", pageWidth / 2, y, { align: "center" });

    y += 14;
    doc.setTextColor(...primaryColor);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("Powered by", pageWidth / 2 - 15, y, { align: "center" });
    doc.setTextColor(...darkColor);
    doc.text("Stepwise Payroll System", pageWidth / 2 + 12, y, { align: "center" });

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
                      placeholder="Monthly amount"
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
                      placeholder="Monthly amount"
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
              Total Monthly CTC: <span className="font-bold text-foreground text-base">Rs.{totalMonthly.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
              <span className="ml-4">Annual CTC: <span className="font-bold text-foreground">Rs.{(totalMonthly * 12).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></span>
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

  if (view === "run" && selectedUser) {
    const earningComps = calculatedComponents.filter(c => c.category === "LOP_CREDIT" || c.category === "FIXED_CREDIT");
    const deductionComps = calculatedComponents.filter(c => c.category === "FIXED_DEDUCTION");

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
              <Label>Days in Month</Label>
              <Input value={daysInMonth} disabled data-testid="input-days-in-month" />
            </div>
            <div className="space-y-2">
              <Label>LOP Days</Label>
              <Input
                type="number"
                min={0}
                max={daysInMonth}
                value={lopDays}
                onChange={e => setLopDays(Math.min(daysInMonth, Math.max(0, Number(e.target.value))))}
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
              {earningComps.map((c, idx) => {
                const globalIdx = calculatedComponents.findIndex(x => x === c);
                return (
                  <div key={idx} className="flex items-center gap-3">
                    <span className="text-sm flex-1 min-w-0 truncate">{c.name}</span>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                      {c.category === "LOP_CREDIT" ? "(LOP)" : "(Fixed)"}
                    </span>
                    <Input
                      type="number"
                      className="w-32"
                      value={c.calculatedAmount ?? c.monthlyAmount}
                      onChange={e => {
                        const updated = [...calculatedComponents];
                        updated[globalIdx] = { ...updated[globalIdx], calculatedAmount: Number(e.target.value), monthlyAmount: c.category === "LOP_CREDIT" ? c.monthlyAmount : Number(e.target.value) };
                        setComponents(updated.map(u => ({ name: u.name, category: u.category, monthlyAmount: u.monthlyAmount, calculatedAmount: u.calculatedAmount })));
                      }}
                      data-testid={`input-run-earning-${idx}`}
                    />
                  </div>
                );
              })}
              <div className="flex items-center justify-between pt-2 border-t font-semibold">
                <span>Gross Earnings</span>
                <span data-testid="text-gross-earnings">Rs.{grossEarnings.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h3 className="font-semibold text-base">Deductions</h3>
            <div className="space-y-3">
              {deductionComps.map((c, idx) => {
                const globalIdx = calculatedComponents.findIndex(x => x === c);
                return (
                  <div key={idx} className="flex items-center gap-3">
                    <span className="text-sm flex-1 min-w-0 truncate">{c.name}</span>
                    <Input
                      type="number"
                      className="w-32"
                      value={c.calculatedAmount ?? c.monthlyAmount}
                      onChange={e => {
                        const updated = [...calculatedComponents];
                        updated[globalIdx] = { ...updated[globalIdx], calculatedAmount: Number(e.target.value), monthlyAmount: Number(e.target.value) };
                        setComponents(updated.map(u => ({ name: u.name, category: u.category, monthlyAmount: u.monthlyAmount, calculatedAmount: u.calculatedAmount })));
                      }}
                      data-testid={`input-run-deduction-${idx}`}
                    />
                  </div>
                );
              })}
              <div className="flex items-center justify-between pt-2 border-t font-semibold">
                <span>Total Deductions</span>
                <span data-testid="text-total-deductions">Rs.{totalDeductions.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </Card>
        </div>

        <Card className="p-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <span className="text-sm text-muted-foreground">Net Pay: </span>
              <span className="text-xl font-bold" data-testid="text-net-pay">Rs.{netPay.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span>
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

      <Card className="p-4">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <Label className="text-sm whitespace-nowrap">Month</Label>
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(Number(e.target.value))}
              className="h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
              data-testid="select-payroll-month"
            >
              {monthNames.map((m, i) => (
                <option key={i} value={i + 1}>{m}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <Label className="text-sm">Year</Label>
            <Input
              type="number"
              value={selectedYear}
              onChange={e => setSelectedYear(Number(e.target.value))}
              className="w-24"
              data-testid="input-payroll-year"
            />
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="table-payroll-employees">
            <thead>
              <tr className="border-b bg-muted/30">
                <th className="px-6 py-4 text-left font-medium text-muted-foreground">Employee ID</th>
                <th className="px-6 py-4 text-left font-medium text-muted-foreground">Name</th>
                <th className="px-6 py-4 text-left font-medium text-muted-foreground">Designation</th>
                <th className="px-6 py-4 text-center font-medium text-muted-foreground">CTC</th>
                <th className="px-6 py-4 text-center font-medium text-muted-foreground">Status</th>
                <th className="px-6 py-4 text-right font-medium text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {employees.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                    No employees found. Add employees in the Admin Panel first.
                  </td>
                </tr>
              ) : (
                employees.map(emp => {
                  const record = payrollRecords.find((r: any) => r.userId === emp.id);
                  return (
                    <tr key={emp.id} className="border-b hover-elevate" data-testid={`row-employee-${emp.employeeId}`}>
                      <td className="px-6 py-4 font-medium">{emp.employeeId || "-"}</td>
                      <td className="px-6 py-4">{emp.firstName} {emp.lastName}</td>
                      <td className="px-6 py-4 text-muted-foreground">{emp.designation || "-"}</td>
                      <td className="px-6 py-4 text-center">
                        <Button
                          variant="outline"
                          className="gap-1 text-xs"
                          onClick={() => openCtcSetup(emp.id)}
                          data-testid={`button-ctc-${emp.employeeId}`}
                        >
                          <Calculator className="w-3 h-3" /> CTC Setup
                        </Button>
                      </td>
                      <td className="px-6 py-4 text-center">
                        {record?.published ? (
                          <span className="text-xs px-2 py-1 rounded-md bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">Published</span>
                        ) : record ? (
                          <span className="text-xs px-2 py-1 rounded-md bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400">Draft</span>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Button
                          className="gap-1"
                          onClick={() => openPayrollRun(emp.id)}
                          data-testid={`button-run-payroll-${emp.employeeId}`}
                        >
                          Run Payroll
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
