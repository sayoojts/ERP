import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Card, Button, Dialog, DialogContent, DialogHeader, DialogTitle,
  Input, Label
} from "@/components/ui/custom-ui";
import {
  Plus, Trash2, AlertCircle, ArrowLeft, Receipt, Edit2, Settings, Pencil, Download, Send, FileText, Mail
} from "lucide-react";
import { format, differenceInDays, isPast, isToday } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { registerRobotoFont } from "@/lib/pdf-utils";

const currencies = [
  { code: "INR", name: "Indian Rupee", symbol: "\u20B9" },
  { code: "USD", name: "US Dollar", symbol: "$" },
  { code: "EUR", name: "Euro", symbol: "\u20AC" },
  { code: "GBP", name: "British Pound", symbol: "\u00A3" },
  { code: "AED", name: "UAE Dirham", symbol: "AED" },
  { code: "SGD", name: "Singapore Dollar", symbol: "S$" },
  { code: "AUD", name: "Australian Dollar", symbol: "A$" },
  { code: "CAD", name: "Canadian Dollar", symbol: "C$" },
  { code: "JPY", name: "Japanese Yen", symbol: "\u00A5" },
  { code: "CNY", name: "Chinese Yuan", symbol: "\u00A5" },
];

const paymentTermsOptions = [
  "Due on Receipt",
  "Due end of the month",
  "Due end of next month",
  "Net 15",
  "Net 30",
  "Net 45",
  "Net 60",
];

const statusColors: Record<string, string> = {
  DRAFT: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  SENT: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  PAID: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
  OVERDUE: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  CANCELLED: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300",
};

type LineItem = { description: string; hsnSac: string; quantity: number; rate: number };

interface InvoiceForm {
  date: string;
  dueDate: string;
  customerName: string;
  customerEmail: string;
  customerAddress: string;
  invoiceNumber: string;
  paymentTerms: string;
  status: string;
  currency: string;
  taxRate: number;
  discount: number;
  notes: string;
  terms: string;
  signatureRequired: boolean;
  items: LineItem[];
}

const defaultForm: InvoiceForm = {
  date: new Date().toISOString().split("T")[0],
  dueDate: new Date().toISOString().split("T")[0],
  customerName: "",
  customerEmail: "",
  customerAddress: "",
  invoiceNumber: "",
  paymentTerms: "Due on Receipt",
  status: "DRAFT",
  currency: "INR",
  taxRate: 0,
  discount: 0,
  notes: "",
  terms: "",
  signatureRequired: false,
  items: [{ description: "", hsnSac: "", quantity: 1, rate: 0 }],
};

interface InvoiceHeaderSettings {
  companyName: string;
  gstin: string;
  email: string;
  phone: string;
  state: string;
  country: string;
  address: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  sealImage: string;
  signatureImage: string;
}

const defaultHeaderSettings: InvoiceHeaderSettings = {
  companyName: "",
  gstin: "",
  email: "",
  phone: "",
  state: "",
  country: "",
  address: "",
  bankName: "",
  accountNumber: "",
  ifscCode: "",
  sealImage: "",
  signatureImage: "",
};

function computeDueDate(invoiceDate: string, paymentTerms: string): string {
  const d = new Date(invoiceDate);
  if (isNaN(d.getTime())) return invoiceDate;

  switch (paymentTerms) {
    case "Due on Receipt":
      return invoiceDate;
    case "Due end of the month": {
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      return last.toISOString().split("T")[0];
    }
    case "Due end of next month": {
      const last = new Date(d.getFullYear(), d.getMonth() + 2, 0);
      return last.toISOString().split("T")[0];
    }
    case "Net 15": {
      d.setDate(d.getDate() + 15);
      return d.toISOString().split("T")[0];
    }
    case "Net 30": {
      d.setDate(d.getDate() + 30);
      return d.toISOString().split("T")[0];
    }
    case "Net 45": {
      d.setDate(d.getDate() + 45);
      return d.toISOString().split("T")[0];
    }
    case "Net 60": {
      d.setDate(d.getDate() + 60);
      return d.toISOString().split("T")[0];
    }
    default:
      return invoiceDate;
  }
}

const currencyWords: Record<string, { main: string; sub: string }> = {
  INR: { main: "Rupees", sub: "Paise" },
  USD: { main: "Dollars", sub: "Cents" },
  EUR: { main: "Euros", sub: "Cents" },
  GBP: { main: "Pounds", sub: "Pence" },
  AED: { main: "Dirhams", sub: "Fils" },
  SGD: { main: "Dollars", sub: "Cents" },
  AUD: { main: "Dollars", sub: "Cents" },
  CAD: { main: "Dollars", sub: "Cents" },
  JPY: { main: "Yen", sub: "Sen" },
  CNY: { main: "Yuan", sub: "Fen" },
};

function numberToWords(num: number, currencyCode: string = "INR"): string {
  if (isNaN(num) || num === 0) return "Zero Only";
  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const useIndian = currencyCode === "INR";
  const cw = currencyWords[currencyCode] || { main: currencyCode, sub: "cents" };

  const intPart = Math.floor(Math.abs(num));
  const decPart = Math.round((Math.abs(num) - intPart) * 100);

  function convertGroup(n: number): string {
    if (n === 0) return "";
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
    return ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " and " + convertGroup(n % 100) : "");
  }

  if (intPart === 0) {
    return decPart > 0 ? convertGroup(decPart) + " " + cw.sub + " Only" : "Zero Only";
  }

  let words = "";
  if (useIndian) {
    const scales = ["", "Thousand", "Lakh", "Crore", "Arab", "Kharab"];
    const groups: number[] = [];
    let remaining = intPart;
    groups.push(remaining % 1000);
    remaining = Math.floor(remaining / 1000);
    while (remaining > 0) {
      groups.push(remaining % 100);
      remaining = Math.floor(remaining / 100);
    }
    for (let i = groups.length - 1; i >= 0; i--) {
      if (groups[i] > 0) {
        words += (words ? " " : "") + convertGroup(groups[i]) + (scales[i] ? " " + scales[i] : "");
      }
    }
  } else {
    const scales = ["", "Thousand", "Million", "Billion"];
    const groups: number[] = [];
    let remaining = intPart;
    while (remaining > 0) {
      groups.push(remaining % 1000);
      remaining = Math.floor(remaining / 1000);
    }
    for (let i = groups.length - 1; i >= 0; i--) {
      if (groups[i] > 0) {
        words += (words ? " " : "") + convertGroup(groups[i]) + (scales[i] ? " " + scales[i] : "");
      }
    }
  }

  words += " " + cw.main;

  if (decPart > 0) {
    words += " and " + convertGroup(decPart) + " " + cw.sub;
  }
  return words + " Only";
}

function formatAmount(num: number): string {
  return num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

async function generateInvoicePDF(invoiceId: number, headerSettings: any, currencyList: typeof currencies, returnBase64: boolean = false): Promise<{ base64: string | null; invoiceNumber: string }> {
  const res = await fetch(`/api/invoices/${invoiceId}`, { credentials: "include" });
  if (!res.ok) throw new Error("Failed to fetch invoice");
  const invoice = await res.json();

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  registerRobotoFont(doc);
  doc.setFont("Roboto", "normal");
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const primaryColor: [number, number, number] = [41, 98, 255];
  const darkColor: [number, number, number] = [33, 37, 41];
  const grayColor: [number, number, number] = [108, 117, 125];
  const lightBg: [number, number, number] = [248, 249, 250];

  doc.setFillColor(...primaryColor);
  doc.rect(0, 0, pageWidth, 40, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.setFont("Roboto", "bold");
  const companyName = headerSettings?.companyName || "Your Company";
  doc.text(companyName.toUpperCase(), margin, 18);

  doc.setFontSize(9);
  doc.setFont("Roboto", "normal");
  const headerLines: string[] = [];
  if (headerSettings?.gstin) headerLines.push("GSTIN: " + headerSettings.gstin);
  if (headerSettings?.email) headerLines.push(headerSettings.email);
  if (headerSettings?.phone) headerLines.push(headerSettings.phone);
  if (headerSettings?.address) headerLines.push(headerSettings.address);
  const loc: string[] = [];
  if (headerSettings?.state) loc.push(headerSettings.state);
  if (headerSettings?.country) loc.push(headerSettings.country);
  if (loc.length) headerLines.push(loc.join(", "));

  let hx = margin;
  const hy = 26;
  headerLines.forEach((line, i) => {
    doc.text(line, margin, hy + i * 4);
  });

  doc.setFontSize(28);
  doc.setFont("Roboto", "bold");
  doc.text("INVOICE", pageWidth - margin, 22, { align: "right" });

  y = 50;

  doc.setFillColor(...lightBg);
  doc.roundedRect(margin, y, contentWidth, 30, 2, 2, "F");

  doc.setTextColor(...darkColor);
  doc.setFontSize(9);
  doc.setFont("Roboto", "bold");
  doc.text("Invoice Number", margin + 5, y + 7);
  doc.setFont("Roboto", "normal");
  doc.text(invoice.invoiceNumber, margin + 5, y + 13);

  doc.setFont("Roboto", "bold");
  doc.text("Invoice Date", margin + 55, y + 7);
  doc.setFont("Roboto", "normal");
  doc.text(format(new Date(invoice.date), "dd/MM/yyyy"), margin + 55, y + 13);

  doc.setFont("Roboto", "bold");
  doc.text("Terms", margin + 105, y + 7);
  doc.setFont("Roboto", "normal");
  doc.text(invoice.paymentTerms || "Due on Receipt", margin + 105, y + 13);

  doc.setFont("Roboto", "bold");
  doc.text("Due Date", margin + 155, y + 7);
  doc.setFont("Roboto", "normal");
  doc.text(format(new Date(invoice.dueDate), "dd/MM/yyyy"), margin + 155, y + 13);

  y += 38;

  doc.setFontSize(10);
  doc.setFont("Roboto", "bold");
  doc.setTextColor(...primaryColor);
  doc.text("BILL TO", margin, y);
  y += 6;

  doc.setTextColor(...darkColor);
  doc.setFontSize(11);
  doc.setFont("Roboto", "bold");
  doc.text(invoice.customerName, margin, y);
  y += 5;
  doc.setFontSize(9);
  doc.setFont("Roboto", "normal");
  doc.setTextColor(...grayColor);
  if (invoice.customerEmail) { doc.text(invoice.customerEmail, margin, y); y += 4; }
  if (invoice.customerAddress) {
    const addrLines = doc.splitTextToSize(invoice.customerAddress, contentWidth / 2);
    doc.text(addrLines, margin, y);
    y += addrLines.length * 4;
  }

  y += 6;

  const pdfSymbolMap: Record<string, string> = {
    INR: "\u20B9", USD: "$", EUR: "EUR ", GBP: "GBP ", AED: "AED ",
    SGD: "S$", AUD: "A$", CAD: "C$", JPY: "JPY ", CNY: "CNY ",
  };
  const sym = pdfSymbolMap[invoice.currency] || (invoice.currency + " ");
  const items = invoice.items || [];
  const tableBody = items.map((item: any, idx: number) => [
    (idx + 1).toString(),
    item.description,
    item.hsnSac || "-",
    item.quantity.toString(),
    sym + formatAmount(Number(item.rate)),
    sym + formatAmount(Number(item.amount) || Number(item.quantity) * Number(item.rate)),
  ]);

  autoTable(doc, {
    startY: y,
    head: [["#", "Item Details", "HSN/SAC", "Qty", "Rate", "Amount"]],
    body: tableBody,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 3, textColor: darkColor, lineColor: [220, 220, 220], lineWidth: 0.3, font: "Roboto" },
    headStyles: { fillColor: primaryColor, textColor: [255, 255, 255], fontStyle: "bold", halign: "left" },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      1: { cellWidth: "auto" },
      2: { cellWidth: 25, halign: "center" },
      3: { cellWidth: 15, halign: "center" },
      4: { cellWidth: 30, halign: "right" },
      5: { cellWidth: 35, halign: "right" },
    },
    margin: { left: margin, right: margin },
  });

  y = (doc as any).lastAutoTable.finalY + 8;

  const computedSubtotal = items.reduce((s: number, i: any) => s + (Number(i.quantity) * Number(i.rate)), 0);
  const safeSubtotal = isNaN(Number(invoice.subtotal)) ? computedSubtotal : Number(invoice.subtotal);
  const safeTaxRate = isNaN(Number(invoice.taxRate)) ? 0 : Number(invoice.taxRate);
  const safeTaxAmount = isNaN(Number(invoice.taxAmount)) ? safeSubtotal * (safeTaxRate / 100) : Number(invoice.taxAmount);
  const safeDiscount = isNaN(Number(invoice.discount)) ? 0 : Number(invoice.discount);
  const safeTotal = isNaN(Number(invoice.total)) ? safeSubtotal + safeTaxAmount - safeDiscount : Number(invoice.total);

  const totalsX = pageWidth - margin - 80;
  doc.setFontSize(9);
  doc.setTextColor(...grayColor);
  doc.setFont("Roboto", "normal");

  doc.text("Sub Total", totalsX, y);
  doc.text(sym + formatAmount(safeSubtotal), pageWidth - margin, y, { align: "right" });
  y += 6;

  if (safeTaxRate > 0) {
    doc.text("Tax (" + safeTaxRate + "%)", totalsX, y);
    doc.text(sym + formatAmount(safeTaxAmount), pageWidth - margin, y, { align: "right" });
    y += 6;
  }

  if (safeDiscount > 0) {
    doc.text("Discount", totalsX, y);
    doc.text("-" + sym + formatAmount(safeDiscount), pageWidth - margin, y, { align: "right" });
    y += 6;
  }

  doc.setDrawColor(...primaryColor);
  doc.setLineWidth(0.5);
  doc.line(totalsX, y, pageWidth - margin, y);
  y += 6;

  doc.setFontSize(12);
  doc.setFont("Roboto", "bold");
  doc.setTextColor(...darkColor);
  doc.text("Total", totalsX, y);
  doc.text(sym + formatAmount(safeTotal), pageWidth - margin, y, { align: "right" });
  y += 8;

  doc.setFontSize(8);
  doc.setFont("Roboto", "italic");
  doc.setTextColor(...grayColor);
  doc.text("Amount in words: " + numberToWords(safeTotal, invoice.currency || "INR"), margin, y);
  y += 10;

  const pageHeight = doc.internal.pageSize.getHeight();
  const checkPageBreak = (needed: number) => {
    if (y + needed > pageHeight - 20) {
      doc.addPage();
      y = margin;
    }
  };

  if (invoice.notes) {
    const notesLines = doc.splitTextToSize(invoice.notes, contentWidth);
    checkPageBreak(notesLines.length * 4 + 12);
    doc.setFontSize(9);
    doc.setFont("Roboto", "bold");
    doc.setTextColor(...primaryColor);
    doc.text("Notes", margin, y);
    y += 5;
    doc.setFont("Roboto", "normal");
    doc.setTextColor(...grayColor);
    doc.text(notesLines, margin, y);
    y += notesLines.length * 4 + 4;
  }

  if (invoice.terms) {
    const termsLines = doc.splitTextToSize(invoice.terms, contentWidth);
    checkPageBreak(termsLines.length * 4 + 12);
    doc.setFontSize(9);
    doc.setFont("Roboto", "bold");
    doc.setTextColor(...primaryColor);
    doc.text("Terms & Conditions", margin, y);
    y += 5;
    doc.setFont("Roboto", "normal");
    doc.setTextColor(...grayColor);
    doc.text(termsLines, margin, y);
    y += termsLines.length * 4 + 4;
  }

  if (headerSettings?.bankName || headerSettings?.accountNumber || headerSettings?.ifscCode) {
    checkPageBreak(30);
    doc.setFillColor(...lightBg);
    doc.roundedRect(margin, y, contentWidth, 24, 2, 2, "F");
    y += 6;
    doc.setFontSize(9);
    doc.setFont("Roboto", "bold");
    doc.setTextColor(...primaryColor);
    doc.text("Bank Details", margin + 5, y);
    y += 5;
    doc.setFont("Roboto", "normal");
    doc.setTextColor(...darkColor);
    const bankInfo: string[] = [];
    if (headerSettings.bankName) bankInfo.push("Bank: " + headerSettings.bankName);
    if (headerSettings.accountNumber) bankInfo.push("A/C No: " + headerSettings.accountNumber);
    if (headerSettings.ifscCode) bankInfo.push("IFSC: " + headerSettings.ifscCode);
    doc.text(bankInfo.join("    |    "), margin + 5, y);
    y += 12;
  }

  if (invoice.signatureRequired && (headerSettings?.sealImage || headerSettings?.signatureImage)) {
    const sealImg = headerSettings?.sealImage || null;
    const signImg = headerSettings?.signatureImage || null;

    const sealH = sealImg ? 25 : 0;
    const signH = signImg ? 20 : 0;
    const spacing = (sealImg && signImg) ? 3 : 0;
    const sigBlockH = sealH + spacing + signH + 14;
    checkPageBreak(sigBlockH + 10);

    y += 4;
    const sigRightX = pageWidth - margin;
    const blockCenterX = sigRightX - 30;
    let curY = y;

    const detectFormat = (dataUrl: string): string => {
      if (dataUrl.startsWith("data:image/jpeg")) return "JPEG";
      if (dataUrl.startsWith("data:image/jpg")) return "JPEG";
      return "PNG";
    };

    if (sealImg) {
      try {
        const sealW = 55;
        doc.addImage(sealImg, detectFormat(sealImg), blockCenterX - sealW / 2, curY, sealW, sealH, undefined, "FAST");
      } catch {}
      curY += sealH + spacing;
    }

    if (signImg) {
      try {
        const signW = 30;
        doc.addImage(signImg, detectFormat(signImg), blockCenterX - signW / 2, curY, signW, signH, undefined, "FAST");
      } catch {}
      curY += signH;
    }

    curY += 3;
    doc.setDrawColor(...grayColor);
    doc.setLineWidth(0.3);
    doc.line(sigRightX - 55, curY, sigRightX - 5, curY);

    curY += 5;
    doc.setFont("Roboto", "bold");
    doc.setFontSize(9);
    doc.setTextColor(...darkColor);
    doc.text("Authorized Signatory", blockCenterX, curY, { align: "center" });

    y = curY + 4;
  }

  doc.setFontSize(8);
  doc.setTextColor(...grayColor);
  doc.setFont("Roboto", "italic");
  const footerY = doc.internal.pageSize.getHeight() - 10;
  doc.text("This is a computer-generated invoice.", pageWidth / 2, footerY, { align: "center" });

  if (returnBase64) {
    return { base64: doc.output("datauristring").split(",")[1], invoiceNumber: invoice.invoiceNumber };
  }
  doc.save(`${invoice.invoiceNumber}.pdf`);
  return { base64: null, invoiceNumber: invoice.invoiceNumber };
}

export default function InvoicesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [view, setView] = useState<"list" | "create" | "edit" | "send">("list");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<InvoiceForm>({ ...defaultForm });
  const [showHeaderSettings, setShowHeaderSettings] = useState(false);
  const [headerForm, setHeaderForm] = useState<InvoiceHeaderSettings>({ ...defaultHeaderSettings });
  const [notesEditable, setNotesEditable] = useState(false);
  const [termsEditable, setTermsEditable] = useState(false);
  const [sendInvoiceId, setSendInvoiceId] = useState<number | null>(null);
  const [emailForm, setEmailForm] = useState({ from: "", to: "", subject: "", body: "" });
  const [attachPdf, setAttachPdf] = useState(true);
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);
  const [sendInvoiceNumber, setSendInvoiceNumber] = useState("");
  const [isSending, setIsSending] = useState(false);

  const { data: invoicesList, isLoading } = useQuery<any[]>({
    queryKey: ["/api/invoices"],
    queryFn: async () => {
      const res = await fetch("/api/invoices", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch invoices");
      return res.json();
    },
  });

  const { data: headerSettings } = useQuery<any>({
    queryKey: ["/api/invoice-settings"],
    queryFn: async () => {
      const res = await fetch("/api/invoice-settings", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch settings");
      return res.json();
    },
  });

  const { data: lastNotesTerms } = useQuery<{ notes: string | null; terms: string | null }>({
    queryKey: ["/api/invoices/last-notes-terms"],
    queryFn: async () => {
      const res = await fetch("/api/invoices/last-notes-terms", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });

  const [pendingSaveAndSend, setPendingSaveAndSend] = useState(false);

  const createMutation = useMutation({
    mutationFn: async (data: InvoiceForm) => {
      const res = await apiRequest("POST", "/api/invoices", data);
      return res.json();
    },
    onSuccess: async (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/invoices"] });
      queryClient.invalidateQueries({ queryKey: ["/api/invoices/last-notes-terms"] });
      if (pendingSaveAndSend && data?.id) {
        await navigateToSendView(data.id);
        setPendingSaveAndSend(false);
      } else {
        setView("list");
        setForm({ ...defaultForm });
        toast({ title: "Invoice created successfully" });
      }
    },
    onError: (error: Error) => {
      setPendingSaveAndSend(false);
      toast({ title: "Failed to create invoice", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: InvoiceForm }) => {
      const res = await apiRequest("PATCH", `/api/invoices/${id}`, data);
      return { ...(await res.json()), id };
    },
    onSuccess: async (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/invoices"] });
      queryClient.invalidateQueries({ queryKey: ["/api/invoices/last-notes-terms"] });
      if (pendingSaveAndSend && data?.id) {
        await navigateToSendView(data.id);
        setPendingSaveAndSend(false);
        setEditingId(null);
      } else {
        setView("list");
        setEditingId(null);
        setForm({ ...defaultForm });
        toast({ title: "Invoice updated successfully" });
      }
    },
    onError: (error: Error) => {
      setPendingSaveAndSend(false);
      toast({ title: "Failed to update invoice", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/invoices/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/invoices"] });
      toast({ title: "Invoice deleted" });
    },
  });

  const headerMutation = useMutation({
    mutationFn: async (data: InvoiceHeaderSettings) => {
      const res = await apiRequest("PUT", "/api/invoice-settings", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/invoice-settings"] });
      setShowHeaderSettings(false);
      toast({ title: "Invoice header settings saved" });
    },
    onError: () => {
      toast({ title: "Failed to save settings", variant: "destructive" });
    },
  });

  const handleEdit = async (id: number) => {
    const res = await fetch(`/api/invoices/${id}`, { credentials: "include" });
    if (!res.ok) return;
    const invoice = await res.json();
    setForm({
      date: invoice.date,
      dueDate: invoice.dueDate,
      customerName: invoice.customerName,
      customerEmail: invoice.customerEmail || "",
      customerAddress: invoice.customerAddress || "",
      invoiceNumber: invoice.invoiceNumber || "",
      paymentTerms: invoice.paymentTerms || "Due on Receipt",
      status: invoice.status,
      currency: invoice.currency,
      taxRate: invoice.taxRate || 0,
      discount: invoice.discount || 0,
      notes: invoice.notes || "",
      terms: invoice.terms || "",
      signatureRequired: invoice.signatureRequired || false,
      items: invoice.items.map((i: any) => ({
        description: i.description,
        hsnSac: i.hsnSac || "",
        quantity: i.quantity,
        rate: i.rate,
      })),
    });
    setNotesEditable(true);
    setTermsEditable(true);
    setEditingId(id);
    setView("edit");
  };

  const handleCreateNew = () => {
    const newForm = { ...defaultForm };
    if (lastNotesTerms) {
      newForm.notes = lastNotesTerms.notes || "";
      newForm.terms = lastNotesTerms.terms || "";
    }
    setForm(newForm);
    setNotesEditable(false);
    setTermsEditable(false);
    setView("create");
  };

  const addItem = () => {
    setForm({ ...form, items: [...form.items, { description: "", hsnSac: "", quantity: 1, rate: 0 }] });
  };

  const removeItem = (index: number) => {
    if (form.items.length <= 1) return;
    setForm({ ...form, items: form.items.filter((_, i) => i !== index) });
  };

  const updateItem = (index: number, field: keyof LineItem, value: string | number) => {
    const newItems = [...form.items];
    newItems[index] = { ...newItems[index], [field]: value };
    setForm({ ...form, items: newItems });
  };

  const handlePaymentTermsChange = (terms: string) => {
    const dueDate = computeDueDate(form.date, terms);
    setForm({ ...form, paymentTerms: terms, dueDate });
  };

  const handleDateChange = (date: string) => {
    const dueDate = computeDueDate(date, form.paymentTerms);
    setForm({ ...form, date, dueDate });
  };

  const subtotal = form.items.reduce((sum, item) => sum + item.quantity * item.rate, 0);
  const taxAmount = subtotal * (form.taxRate / 100);
  const total = subtotal + taxAmount - form.discount;

  const getCurrencySymbol = (code: string) => currencies.find(c => c.code === code)?.symbol || code;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = form.items.filter(i => i.description.trim() !== "");
    if (validItems.length === 0) {
      toast({ title: "At least one line item is required", variant: "destructive" });
      return;
    }
    const payload = { ...form, items: validItems };
    if (view === "edit" && editingId) {
      updateMutation.mutate({ id: editingId, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const openHeaderSettings = () => {
    if (headerSettings) {
      setHeaderForm({
        companyName: headerSettings.companyName || "",
        gstin: headerSettings.gstin || "",
        email: headerSettings.email || "",
        phone: headerSettings.phone || "",
        state: headerSettings.state || "",
        country: headerSettings.country || "",
        address: headerSettings.address || "",
        bankName: headerSettings.bankName || "",
        accountNumber: headerSettings.accountNumber || "",
        ifscCode: headerSettings.ifscCode || "",
        sealImage: headerSettings.sealImage || "",
        signatureImage: headerSettings.signatureImage || "",
      });
    }
    setShowHeaderSettings(true);
  };

  const handleDownloadPDF = async (invoiceId: number) => {
    try {
      await generateInvoicePDF(invoiceId, headerSettings, currencies);
    } catch {
      toast({ title: "Failed to generate PDF", variant: "destructive" });
    }
  };

  const navigateToSendView = async (invoiceId: number) => {
    try {
      const invRes = await fetch(`/api/invoices/${invoiceId}`, { credentials: "include" });
      if (!invRes.ok) throw new Error("Failed to fetch invoice");
      const invoice = await invRes.json();

      const result = await generateInvoicePDF(invoiceId, headerSettings, currencies, true);

      const companyName = headerSettings?.companyName || "Your Company";
      const fromEmail = headerSettings?.email || "";
      const sym = currencies.find(c => c.code === invoice.currency)?.symbol || invoice.currency;

      setSendInvoiceId(invoiceId);
      setSendInvoiceNumber(invoice.invoiceNumber);
      setPdfBase64(result.base64);
      setEmailForm({
        from: fromEmail,
        to: invoice.customerEmail || "",
        subject: `Invoice - ${invoice.invoiceNumber} from ${companyName}`,
        body: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
<div style="background: #2962FF; color: white; padding: 14px 20px; text-align: center; font-size: 16px; font-weight: bold;">Invoice #${invoice.invoiceNumber}</div>
<div style="padding: 20px;">
<p>Dear ${invoice.customerName},</p>
<p>Thank you for your business. Your invoice can be viewed, printed and downloaded as PDF from the link below. You can also choose to pay it online.</p>
<div style="background: #fffde7; border: 1px solid #fdd835; padding: 20px; text-align: center; margin: 20px 0; border-radius: 4px;">
<p style="font-weight: bold; margin: 0 0 8px 0;">INVOICE AMOUNT</p>
<p style="font-size: 24px; color: #d32f2f; font-weight: bold; margin: 0;">${sym}${Number(invoice.total).toFixed(2)}</p>
</div>
<table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
<tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Invoice No.</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${invoice.invoiceNumber}</td></tr>
<tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Invoice Date</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${format(new Date(invoice.date), "dd/MM/yyyy")}</td></tr>
<tr><td style="padding: 8px; border-bottom: 1px solid #eee; font-weight: bold;">Due Date</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${format(new Date(invoice.dueDate), "dd/MM/yyyy")}</td></tr>
</table>
</div>
</div>`,
      });
      setAttachPdf(true);
      setView("send");
      setForm({ ...defaultForm });
    } catch (err) {
      toast({ title: "Failed to prepare email", variant: "destructive" });
    }
  };

  const handleSaveAndSend = () => {
    const validItems = form.items.filter(i => i.description.trim() !== "");
    if (validItems.length === 0) {
      toast({ title: "At least one line item is required", variant: "destructive" });
      return;
    }
    setPendingSaveAndSend(true);
    const payload = { ...form, items: validItems };
    if (view === "edit" && editingId) {
      updateMutation.mutate({ id: editingId, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleSendEmail = async () => {
    if (!sendInvoiceId) return;
    if (!emailForm.to) {
      toast({ title: "Please enter a recipient email address", variant: "destructive" });
      return;
    }
    setIsSending(true);
    try {
      const res = await apiRequest("POST", `/api/invoices/${sendInvoiceId}/send-email`, {
        to: emailForm.to,
        subject: emailForm.subject,
        body: emailForm.body,
        pdfBase64: attachPdf ? pdfBase64 : null,
      });
      const result = await res.json();
      queryClient.invalidateQueries({ queryKey: ["/api/invoices"] });
      toast({ title: "Invoice email sent successfully" });
      setView("list");
    } catch (err: any) {
      toast({ title: "Failed to send email", description: err.message, variant: "destructive" });
    } finally {
      setIsSending(false);
    }
  };

  if (!user?.isAdmin) return null;

  if (view === "send") {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => { setView("list"); setSendInvoiceId(null); }}
            data-testid="button-back-from-send"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h2 className="text-2xl font-bold" data-testid="text-send-invoice-title">
              Email To {sendInvoiceNumber}
            </h2>
          </div>
        </div>

        <Card className="p-6 space-y-4">
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <Label className="w-16 text-muted-foreground text-sm">From</Label>
              <Input
                type="email"
                value={emailForm.from}
                onChange={e => setEmailForm({ ...emailForm, from: e.target.value })}
                placeholder="sender@company.com"
                className="flex-1"
                data-testid="input-email-from"
                disabled
              />
            </div>
            <div className="flex items-center gap-4">
              <Label className="w-16 text-muted-foreground text-sm">To</Label>
              <Input
                type="email"
                value={emailForm.to}
                onChange={e => setEmailForm({ ...emailForm, to: e.target.value })}
                placeholder="recipient@example.com"
                className="flex-1"
                data-testid="input-email-to"
              />
            </div>
            <div className="flex items-center gap-4">
              <Label className="w-16 text-muted-foreground text-sm">Subject</Label>
              <Input
                value={emailForm.subject}
                onChange={e => setEmailForm({ ...emailForm, subject: e.target.value })}
                className="flex-1"
                data-testid="input-email-subject"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div
              className="min-h-[280px] rounded-md border border-input bg-background p-4 text-sm overflow-auto"
              dangerouslySetInnerHTML={{ __html: emailForm.body }}
              data-testid="text-email-body-preview"
            />
          </div>
        </Card>

        <Card className="p-4">
          <label className="flex items-center gap-3 cursor-pointer" data-testid="label-attach-pdf">
            <input
              type="checkbox"
              checked={attachPdf}
              onChange={e => setAttachPdf(e.target.checked)}
              className="w-4 h-4 rounded border-input"
              data-testid="checkbox-attach-pdf"
            />
            <span className="text-sm font-medium">Attach Invoice PDF</span>
            {attachPdf && (
              <span className="flex items-center gap-2 ml-auto text-sm text-muted-foreground">
                <FileText className="w-4 h-4 text-red-500" />
                {sendInvoiceNumber}
              </span>
            )}
          </label>
        </Card>

        <div className="flex gap-3">
          <Button
            onClick={handleSendEmail}
            disabled={isSending}
            className="gap-2"
            data-testid="button-send-email"
          >
            <Send className="w-4 h-4" />
            {isSending ? "Sending..." : "Send"}
          </Button>
          <Button
            variant="ghost"
            onClick={() => { setView("list"); setSendInvoiceId(null); }}
            data-testid="button-cancel-send"
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  if (view === "create" || view === "edit") {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => { setView("list"); setEditingId(null); setForm({ ...defaultForm }); }}
            data-testid="button-back-invoices"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h2 className="text-2xl font-bold" data-testid="text-invoice-form-title">
              {view === "edit" ? "Edit Invoice" : "Create Invoice"}
            </h2>
            <p className="text-muted-foreground mt-1">
              {view === "edit" ? "Update invoice details." : "Fill in the details to generate a new invoice."}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <Card className="p-6 space-y-4">
            <h3 className="font-semibold text-base">Invoice Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Invoice Date</Label>
                <Input
                  type="date"
                  value={form.date}
                  onChange={e => handleDateChange(e.target.value)}
                  required
                  data-testid="input-invoice-date"
                />
              </div>
              <div className="space-y-2">
                <Label>Terms</Label>
                <select
                  value={form.paymentTerms}
                  onChange={e => handlePaymentTermsChange(e.target.value)}
                  className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="select-payment-terms"
                >
                  {paymentTermsOptions.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Due Date</Label>
                <Input
                  type="date"
                  value={form.dueDate}
                  onChange={e => setForm({ ...form, dueDate: e.target.value })}
                  required
                  data-testid="input-invoice-due-date"
                />
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <select
                  value={form.status}
                  onChange={e => setForm({ ...form, status: e.target.value })}
                  className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="select-invoice-status"
                >
                  <option value="DRAFT">Draft</option>
                  <option value="SENT">Sent</option>
                  <option value="PAID">Paid</option>
                  <option value="OVERDUE">Overdue</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label>Currency</Label>
                <select
                  value={form.currency}
                  onChange={e => setForm({ ...form, currency: e.target.value })}
                  className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="select-invoice-currency"
                >
                  {currencies.map(c => (
                    <option key={c.code} value={c.code}>{c.code} - {c.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Invoice #</Label>
                <Input
                  value={form.invoiceNumber}
                  onChange={e => setForm({ ...form, invoiceNumber: e.target.value })}
                  placeholder="INV-2026-0001"
                  data-testid="input-invoice-number"
                />
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <h3 className="font-semibold text-base">Customer Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Customer Name</Label>
                <Input
                  value={form.customerName}
                  onChange={e => setForm({ ...form, customerName: e.target.value })}
                  required
                  placeholder="Customer / Company Name"
                  data-testid="input-invoice-customer-name"
                />
              </div>
              <div className="space-y-2">
                <Label>Customer Email</Label>
                <Input
                  type="email"
                  value={form.customerEmail}
                  onChange={e => setForm({ ...form, customerEmail: e.target.value })}
                  placeholder="customer@example.com"
                  data-testid="input-invoice-customer-email"
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Customer Address</Label>
                <Input
                  value={form.customerAddress}
                  onChange={e => setForm({ ...form, customerAddress: e.target.value })}
                  placeholder="Full address"
                  data-testid="input-invoice-customer-address"
                />
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <div className="flex justify-between items-center flex-wrap gap-2">
              <h3 className="font-semibold text-base">Item Table</h3>
              <Button type="button" variant="outline" className="gap-2" onClick={addItem} data-testid="button-add-item">
                <Plus className="w-4 h-4" /> Add Row
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="table-line-items">
                <thead className="border-b">
                  <tr>
                    <th className="py-3 text-left font-medium text-muted-foreground pr-2 w-8">#</th>
                    <th className="py-3 text-left font-medium text-muted-foreground pr-4">ITEM DETAILS</th>
                    <th className="py-3 text-left font-medium text-muted-foreground w-32 px-2">HSN/SAC</th>
                    <th className="py-3 text-right font-medium text-muted-foreground w-24 px-2">QUANTITY</th>
                    <th className="py-3 text-right font-medium text-muted-foreground w-32 px-2">RATE</th>
                    <th className="py-3 text-right font-medium text-muted-foreground w-32 px-2">AMOUNT</th>
                    <th className="py-3 w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {form.items.map((item, idx) => (
                    <tr key={idx} data-testid={`row-item-${idx}`}>
                      <td className="py-2 pr-2 text-muted-foreground text-center">{idx + 1}</td>
                      <td className="py-2 pr-4">
                        <Input
                          value={item.description}
                          onChange={e => updateItem(idx, "description", e.target.value)}
                          placeholder="Type or click to select an item"
                          data-testid={`input-item-desc-${idx}`}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <Input
                          value={item.hsnSac}
                          onChange={e => updateItem(idx, "hsnSac", e.target.value)}
                          placeholder="e.g. 998316"
                          data-testid={`input-item-hsn-${idx}`}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.quantity}
                          onChange={e => updateItem(idx, "quantity", parseFloat(e.target.value) || 0)}
                          className="text-right"
                          data-testid={`input-item-qty-${idx}`}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.rate}
                          onChange={e => updateItem(idx, "rate", parseFloat(e.target.value) || 0)}
                          className="text-right"
                          data-testid={`input-item-rate-${idx}`}
                        />
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-sm" data-testid={`text-item-amount-${idx}`}>
                        {getCurrencySymbol(form.currency)}{(item.quantity * item.rate).toFixed(2)}
                      </td>
                      <td className="py-2 text-center">
                        {form.items.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeItem(idx)}
                            data-testid={`button-remove-item-${idx}`}
                          >
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between items-start flex-wrap gap-6 pt-4">
              <div className="text-right font-semibold text-sm text-muted-foreground">
                Total ({getCurrencySymbol(form.currency)})
              </div>
              <div className="w-full max-w-xs space-y-3 text-sm">
                <div className="flex justify-between gap-4 items-center">
                  <span className="text-muted-foreground">Sub Total</span>
                  <span className="font-mono" data-testid="text-subtotal">
                    {getCurrencySymbol(form.currency)}{subtotal.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between gap-4 items-center">
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Tax</span>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.taxRate}
                      onChange={e => setForm({ ...form, taxRate: parseFloat(e.target.value) || 0 })}
                      className="w-16 h-7 text-right text-xs"
                      data-testid="input-tax-rate"
                    />
                    <span className="text-muted-foreground text-xs">%</span>
                  </div>
                  <span className="font-mono" data-testid="text-tax-amount">
                    {getCurrencySymbol(form.currency)}{taxAmount.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between gap-4 items-center">
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">Discount</span>
                  </div>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.discount}
                    onChange={e => setForm({ ...form, discount: parseFloat(e.target.value) || 0 })}
                    className="w-28 h-7 text-right text-xs"
                    data-testid="input-discount"
                  />
                </div>
                <div className="flex justify-between gap-4 items-center border-t pt-3 font-semibold">
                  <span>Total</span>
                  <span className="font-mono text-lg" data-testid="text-total">
                    {getCurrencySymbol(form.currency)}{total.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label className="font-semibold">Customer Notes</Label>
                  {!notesEditable && view === "create" && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setNotesEditable(true)} data-testid="button-edit-notes">
                      <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
                    </Button>
                  )}
                </div>
                {notesEditable || view === "edit" ? (
                  <textarea
                    value={form.notes}
                    onChange={e => setForm({ ...form, notes: e.target.value })}
                    placeholder="Bank details, payment instructions, etc."
                    className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    data-testid="input-invoice-notes"
                  />
                ) : (
                  <div
                    className="min-h-[100px] rounded-md border border-input bg-muted/30 px-3 py-2 text-sm whitespace-pre-wrap cursor-pointer"
                    onClick={() => setNotesEditable(true)}
                    data-testid="text-invoice-notes-preview"
                  >
                    {form.notes || <span className="text-muted-foreground">No notes from previous invoice. Click Edit to add.</span>}
                  </div>
                )}
                <p className="text-xs text-muted-foreground">Will be displayed on the invoice</p>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label className="font-semibold">Terms & Conditions</Label>
                  {!termsEditable && view === "create" && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setTermsEditable(true)} data-testid="button-edit-terms">
                      <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
                    </Button>
                  )}
                </div>
                {termsEditable || view === "edit" ? (
                  <textarea
                    value={form.terms}
                    onChange={e => setForm({ ...form, terms: e.target.value })}
                    placeholder="Terms and conditions"
                    className="w-full min-h-[100px] rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    data-testid="input-invoice-terms"
                  />
                ) : (
                  <div
                    className="min-h-[100px] rounded-md border border-input bg-muted/30 px-3 py-2 text-sm whitespace-pre-wrap cursor-pointer"
                    onClick={() => setTermsEditable(true)}
                    data-testid="text-invoice-terms-preview"
                  >
                    {form.terms || <span className="text-muted-foreground">No terms from previous invoice. Click Edit to add.</span>}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="signatureRequired"
                checked={form.signatureRequired}
                onChange={e => setForm({ ...form, signatureRequired: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300"
                data-testid="checkbox-signature-required"
              />
              <Label htmlFor="signatureRequired" className="cursor-pointer">Signature Required?</Label>
              <span className="text-xs text-muted-foreground">(Adds company seal and signature to PDF)</span>
            </div>
          </Card>

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => { setView("list"); setEditingId(null); setForm({ ...defaultForm }); }}
              data-testid="button-cancel-invoice"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="outline"
              disabled={createMutation.isPending || updateMutation.isPending}
              data-testid="button-save-invoice"
            >
              {(createMutation.isPending || updateMutation.isPending) && !pendingSaveAndSend
                ? "Saving..."
                : view === "edit" ? "Update Invoice" : "Save as Draft"}
            </Button>
            <Button
              type="button"
              disabled={createMutation.isPending || updateMutation.isPending}
              onClick={handleSaveAndSend}
              className="gap-2"
              data-testid="button-save-and-send"
            >
              <Send className="w-4 h-4" />
              {(createMutation.isPending || updateMutation.isPending) && pendingSaveAndSend
                ? "Saving..."
                : "Save and Send"}
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h2 className="text-2xl font-bold" data-testid="text-invoices-title">Invoices</h2>
          <p className="text-muted-foreground mt-1">Create and manage invoices.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="gap-2" onClick={openHeaderSettings} data-testid="button-invoice-settings">
            <Settings className="w-4 h-4" />
            Invoice Header
          </Button>
          <Button className="gap-2" onClick={handleCreateNew} data-testid="button-create-invoice">
            <Plus className="w-4 h-4" />
            New Invoice
          </Button>
        </div>
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading invoices...</div>
        ) : !invoicesList || invoicesList.length === 0 ? (
          <div className="p-12 flex flex-col items-center justify-center text-center">
            <div className="bg-muted p-4 rounded-full mb-4">
              <AlertCircle className="w-8 h-8 text-muted-foreground" />
            </div>
            <h4 className="text-lg font-semibold mb-2">No invoices found</h4>
            <p className="text-muted-foreground">Create your first invoice to get started.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="table-invoices">
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Date</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Invoice #</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Customer Name</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Status</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Terms</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Due Date</th>
                  <th className="px-6 py-4 text-right font-medium text-muted-foreground">Total</th>
                  <th className="px-6 py-4 text-right font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {invoicesList.map((inv: any) => (
                  <tr key={inv.id} className="hover:bg-muted/30 transition-colors" data-testid={`row-invoice-${inv.id}`}>
                    <td className="px-6 py-4 text-muted-foreground">
                      {format(new Date(inv.date), 'dd/MM/yyyy')}
                    </td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => handleEdit(inv.id)}
                        className="text-primary font-medium hover:underline"
                        data-testid={`link-invoice-${inv.id}`}
                      >
                        {inv.invoiceNumber}
                      </button>
                    </td>
                    <td className="px-6 py-4 font-medium">
                      {inv.customerName}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-block px-2.5 py-1 rounded-md text-xs font-medium ${(() => {
                        if (inv.status === "PAID") return statusColors.PAID;
                        if (inv.status === "CANCELLED") return statusColors.CANCELLED;
                        const dueDate = new Date(inv.dueDate);
                        const today = new Date();
                        today.setHours(0, 0, 0, 0);
                        dueDate.setHours(0, 0, 0, 0);
                        const days = differenceInDays(dueDate, today);
                        if (days < 0) return statusColors.OVERDUE;
                        if (days <= 3) return "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300";
                        return statusColors.SENT;
                      })()}`} data-testid={`badge-status-${inv.id}`}>
                        {(() => {
                          if (inv.status === "PAID") return "Paid";
                          if (inv.status === "CANCELLED") return "Cancelled";
                          const dueDate = new Date(inv.dueDate);
                          const today = new Date();
                          today.setHours(0, 0, 0, 0);
                          dueDate.setHours(0, 0, 0, 0);
                          const days = differenceInDays(dueDate, today);
                          if (days < 0) return `Overdue by ${Math.abs(days)} day${Math.abs(days) !== 1 ? 's' : ''}`;
                          if (days === 0) return "Due today";
                          return `Due in ${days} day${days !== 1 ? 's' : ''}`;
                        })()}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground text-xs">
                      {inv.paymentTerms || "Due on Receipt"}
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {format(new Date(inv.dueDate), 'dd/MM/yyyy')}
                    </td>
                    <td className="px-6 py-4 text-right font-mono font-medium" data-testid={`text-invoice-total-${inv.id}`}>
                      {getCurrencySymbol(inv.currency)}{Number(inv.total).toFixed(2)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDownloadPDF(inv.id)}
                          data-testid={`button-download-invoice-${inv.id}`}
                        >
                          <Download className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEdit(inv.id)}
                          data-testid={`button-edit-invoice-${inv.id}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            if (confirm("Delete this invoice?")) {
                              deleteMutation.mutate(inv.id);
                            }
                          }}
                          data-testid={`button-delete-invoice-${inv.id}`}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog open={showHeaderSettings} onOpenChange={setShowHeaderSettings}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Invoice Header Settings</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-sm text-muted-foreground">
              These details will appear on all your invoices as the company header.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Company Name</Label>
                <Input
                  value={headerForm.companyName}
                  onChange={e => setHeaderForm({ ...headerForm, companyName: e.target.value })}
                  placeholder="STEPWISE IT CONSULTANCY LLP"
                  data-testid="input-header-company-name"
                />
              </div>
              <div className="space-y-2">
                <Label>GSTIN</Label>
                <Input
                  value={headerForm.gstin}
                  onChange={e => setHeaderForm({ ...headerForm, gstin: e.target.value })}
                  placeholder="29AFRFS4813D1ZO"
                  data-testid="input-header-gstin"
                />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input
                  type="email"
                  value={headerForm.email}
                  onChange={e => setHeaderForm({ ...headerForm, email: e.target.value })}
                  placeholder="company@example.com"
                  data-testid="input-header-email"
                />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input
                  value={headerForm.phone}
                  onChange={e => setHeaderForm({ ...headerForm, phone: e.target.value })}
                  placeholder="+91 98765 43210"
                  data-testid="input-header-phone"
                />
              </div>
              <div className="space-y-2">
                <Label>State</Label>
                <Input
                  value={headerForm.state}
                  onChange={e => setHeaderForm({ ...headerForm, state: e.target.value })}
                  placeholder="Karnataka"
                  data-testid="input-header-state"
                />
              </div>
              <div className="space-y-2">
                <Label>Country</Label>
                <Input
                  value={headerForm.country}
                  onChange={e => setHeaderForm({ ...headerForm, country: e.target.value })}
                  placeholder="India"
                  data-testid="input-header-country"
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Address</Label>
                <Input
                  value={headerForm.address}
                  onChange={e => setHeaderForm({ ...headerForm, address: e.target.value })}
                  placeholder="Full company address"
                  data-testid="input-header-address"
                />
              </div>
            </div>

            <h4 className="font-semibold text-sm pt-4 border-t">Bank Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Bank Name</Label>
                <Input
                  value={headerForm.bankName}
                  onChange={e => setHeaderForm({ ...headerForm, bankName: e.target.value })}
                  placeholder="Kotak Mahindra Bank"
                  data-testid="input-header-bank-name"
                />
              </div>
              <div className="space-y-2">
                <Label>Account Number</Label>
                <Input
                  value={headerForm.accountNumber}
                  onChange={e => setHeaderForm({ ...headerForm, accountNumber: e.target.value })}
                  placeholder="0051642501"
                  data-testid="input-header-account-number"
                />
              </div>
              <div className="space-y-2">
                <Label>IFSC Code</Label>
                <Input
                  value={headerForm.ifscCode}
                  onChange={e => setHeaderForm({ ...headerForm, ifscCode: e.target.value })}
                  placeholder="KKBK0008154"
                  data-testid="input-header-ifsc"
                />
              </div>
            </div>

            <h4 className="font-semibold text-sm pt-4 border-t">Seal & Signature</h4>
            <p className="text-xs text-muted-foreground">Upload company seal and authorized signature images. These will appear on invoice PDFs when "Signature Required" is checked.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Company Seal</Label>
                {headerForm.sealImage ? (
                  <div className="space-y-2">
                    <img src={headerForm.sealImage} alt="Seal" className="max-h-24 rounded border p-1 bg-white" data-testid="img-seal-preview" />
                    <Button type="button" variant="ghost" size="sm" onClick={() => setHeaderForm({ ...headerForm, sealImage: "" })} data-testid="button-remove-seal">Remove</Button>
                  </div>
                ) : (
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => setHeaderForm({ ...headerForm, sealImage: reader.result as string });
                      reader.readAsDataURL(file);
                    }}
                    data-testid="input-upload-seal"
                  />
                )}
              </div>
              <div className="space-y-2">
                <Label>Authorized Signature</Label>
                {headerForm.signatureImage ? (
                  <div className="space-y-2">
                    <img src={headerForm.signatureImage} alt="Signature" className="max-h-24 rounded border p-1 bg-white" data-testid="img-signature-preview" />
                    <Button type="button" variant="ghost" size="sm" onClick={() => setHeaderForm({ ...headerForm, signatureImage: "" })} data-testid="button-remove-signature">Remove</Button>
                  </div>
                ) : (
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => setHeaderForm({ ...headerForm, signatureImage: reader.result as string });
                      reader.readAsDataURL(file);
                    }}
                    data-testid="input-upload-signature"
                  />
                )}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button variant="ghost" onClick={() => setShowHeaderSettings(false)}>Cancel</Button>
              <Button
                onClick={() => headerMutation.mutate(headerForm)}
                disabled={headerMutation.isPending}
                data-testid="button-save-header-settings"
              >
                {headerMutation.isPending ? "Saving..." : "Save Settings"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
