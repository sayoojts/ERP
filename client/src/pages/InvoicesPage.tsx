import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Card, Button, Dialog, DialogContent, DialogHeader, DialogTitle,
  Input, Label
} from "@/components/ui/custom-ui";
import {
  Plus, Trash2, AlertCircle, ArrowLeft, Receipt, Edit2, Settings, Pencil
} from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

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
  orderNumber: string;
  paymentTerms: string;
  status: string;
  currency: string;
  taxRate: number;
  discount: number;
  notes: string;
  terms: string;
  items: LineItem[];
}

const defaultForm: InvoiceForm = {
  date: new Date().toISOString().split("T")[0],
  dueDate: new Date().toISOString().split("T")[0],
  customerName: "",
  customerEmail: "",
  customerAddress: "",
  orderNumber: "",
  paymentTerms: "Due on Receipt",
  status: "DRAFT",
  currency: "INR",
  taxRate: 0,
  discount: 0,
  notes: "",
  terms: "",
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

export default function InvoicesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [view, setView] = useState<"list" | "create" | "edit">("list");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<InvoiceForm>({ ...defaultForm });
  const [showHeaderSettings, setShowHeaderSettings] = useState(false);
  const [headerForm, setHeaderForm] = useState<InvoiceHeaderSettings>({ ...defaultHeaderSettings });
  const [notesEditable, setNotesEditable] = useState(false);
  const [termsEditable, setTermsEditable] = useState(false);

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

  const createMutation = useMutation({
    mutationFn: async (data: InvoiceForm) => {
      const res = await apiRequest("POST", "/api/invoices", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/invoices"] });
      queryClient.invalidateQueries({ queryKey: ["/api/invoices/last-notes-terms"] });
      setView("list");
      setForm({ ...defaultForm });
      toast({ title: "Invoice created successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to create invoice", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: InvoiceForm }) => {
      const res = await apiRequest("PATCH", `/api/invoices/${id}`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/invoices"] });
      queryClient.invalidateQueries({ queryKey: ["/api/invoices/last-notes-terms"] });
      setView("list");
      setEditingId(null);
      setForm({ ...defaultForm });
      toast({ title: "Invoice updated successfully" });
    },
    onError: (error: Error) => {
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
      orderNumber: invoice.orderNumber || "",
      paymentTerms: invoice.paymentTerms || "Due on Receipt",
      status: invoice.status,
      currency: invoice.currency,
      taxRate: invoice.taxRate || 0,
      discount: invoice.discount || 0,
      notes: invoice.notes || "",
      terms: invoice.terms || "",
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
      });
    }
    setShowHeaderSettings(true);
  };

  if (!user?.isAdmin) return null;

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
                <Label>Order Number</Label>
                <Input
                  value={form.orderNumber}
                  onChange={e => setForm({ ...form, orderNumber: e.target.value })}
                  placeholder="PO-001"
                  data-testid="input-invoice-order-number"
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
          </Card>

          <div className="flex justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => { setView("list"); setEditingId(null); setForm({ ...defaultForm }); }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={createMutation.isPending || updateMutation.isPending}
              data-testid="button-save-invoice"
            >
              {(createMutation.isPending || updateMutation.isPending)
                ? "Saving..."
                : view === "edit" ? "Update Invoice" : "Save as Draft"}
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
                      <span className={`inline-block px-2.5 py-1 rounded-md text-xs font-medium ${statusColors[inv.status] || ""}`} data-testid={`badge-status-${inv.id}`}>
                        {inv.status}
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
