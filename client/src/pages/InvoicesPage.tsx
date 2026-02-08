import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Card, Button, Dialog, DialogContent, DialogHeader, DialogTitle,
  Input, Label, Tabs, TabsContent, TabsList, TabsTrigger
} from "@/components/ui/custom-ui";
import {
  Plus, Trash2, AlertCircle, ArrowLeft, Receipt, Edit2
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

const statusColors: Record<string, string> = {
  DRAFT: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  SENT: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  PAID: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
  OVERDUE: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  CANCELLED: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300",
};

type LineItem = { description: string; quantity: number; rate: number };

interface InvoiceForm {
  date: string;
  dueDate: string;
  customerName: string;
  customerEmail: string;
  customerAddress: string;
  orderNumber: string;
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
  dueDate: new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0],
  customerName: "",
  customerEmail: "",
  customerAddress: "",
  orderNumber: "",
  status: "DRAFT",
  currency: "INR",
  taxRate: 0,
  discount: 0,
  notes: "",
  terms: "",
  items: [{ description: "", quantity: 1, rate: 0 }],
};

export default function InvoicesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [view, setView] = useState<"list" | "create" | "edit">("list");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<InvoiceForm>({ ...defaultForm });

  const { data: invoicesList, isLoading } = useQuery<any[]>({
    queryKey: ["/api/invoices"],
    queryFn: async () => {
      const res = await fetch("/api/invoices", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch invoices");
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
      status: invoice.status,
      currency: invoice.currency,
      taxRate: invoice.taxRate || 0,
      discount: invoice.discount || 0,
      notes: invoice.notes || "",
      terms: invoice.terms || "",
      items: invoice.items.map((i: any) => ({
        description: i.description,
        quantity: i.quantity,
        rate: i.rate,
      })),
    });
    setEditingId(id);
    setView("edit");
  };

  const addItem = () => {
    setForm({ ...form, items: [...form.items, { description: "", quantity: 1, rate: 0 }] });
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

  if (!user?.isAdmin) return null;

  if (view === "create" || view === "edit") {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            className="h-9 w-9 p-0"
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
                <Label>Date</Label>
                <Input
                  type="date"
                  value={form.date}
                  onChange={e => setForm({ ...form, date: e.target.value })}
                  required
                  data-testid="input-invoice-date"
                />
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
              <h3 className="font-semibold text-base">Line Items</h3>
              <Button type="button" variant="outline" className="gap-2" onClick={addItem} data-testid="button-add-item">
                <Plus className="w-4 h-4" /> Add Item
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="table-line-items">
                <thead className="border-b">
                  <tr>
                    <th className="py-3 text-left font-medium text-muted-foreground pr-4">Description</th>
                    <th className="py-3 text-right font-medium text-muted-foreground w-28 px-2">Qty</th>
                    <th className="py-3 text-right font-medium text-muted-foreground w-32 px-2">Rate ({getCurrencySymbol(form.currency)})</th>
                    <th className="py-3 text-right font-medium text-muted-foreground w-32 px-2">Amount</th>
                    <th className="py-3 w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {form.items.map((item, idx) => (
                    <tr key={idx} data-testid={`row-item-${idx}`}>
                      <td className="py-2 pr-4">
                        <Input
                          value={item.description}
                          onChange={e => updateItem(idx, "description", e.target.value)}
                          placeholder="Item description"
                          data-testid={`input-item-desc-${idx}`}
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
                            className="h-9 w-9 p-0"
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

            <div className="flex justify-end">
              <div className="w-full max-w-xs space-y-3 text-sm">
                <div className="flex justify-between gap-4 items-center">
                  <span className="text-muted-foreground">Subtotal</span>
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
            <h3 className="font-semibold text-base">Additional Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Notes</Label>
                <textarea
                  value={form.notes}
                  onChange={e => setForm({ ...form, notes: e.target.value })}
                  placeholder="Notes for the customer (optional)"
                  className="w-full min-h-[80px] rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="input-invoice-notes"
                />
              </div>
              <div className="space-y-2">
                <Label>Terms & Conditions</Label>
                <textarea
                  value={form.terms}
                  onChange={e => setForm({ ...form, terms: e.target.value })}
                  placeholder="Payment terms (optional)"
                  className="w-full min-h-[80px] rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="input-invoice-terms"
                />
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
                : view === "edit" ? "Update Invoice" : "Create Invoice"}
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
        <Button className="gap-2" onClick={() => { setForm({ ...defaultForm }); setView("create"); }} data-testid="button-create-invoice">
          <Plus className="w-4 h-4" />
          New Invoice
        </Button>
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
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Order Number</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Customer Name</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Status</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Due Date</th>
                  <th className="px-6 py-4 text-right font-medium text-muted-foreground">Total</th>
                  <th className="px-6 py-4 text-right font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {invoicesList.map((inv: any) => (
                  <tr key={inv.id} className="hover:bg-muted/30 transition-colors" data-testid={`row-invoice-${inv.id}`}>
                    <td className="px-6 py-4 text-muted-foreground">
                      {format(new Date(inv.date), 'MM/dd/yyyy')}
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
                    <td className="px-6 py-4 text-muted-foreground">
                      {inv.orderNumber || "-"}
                    </td>
                    <td className="px-6 py-4 font-medium">
                      {inv.customerName}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-semibold ${statusColors[inv.status] || ""}`} data-testid={`status-invoice-${inv.id}`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {format(new Date(inv.dueDate), 'MM/dd/yyyy')}
                    </td>
                    <td className="px-6 py-4 text-right font-mono">
                      {getCurrencySymbol(inv.currency)}{Number(inv.total).toFixed(2)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="outline"
                          className="h-9 w-9 p-0"
                          onClick={() => handleEdit(inv.id)}
                          data-testid={`button-edit-invoice-${inv.id}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="destructive"
                          className="h-9 w-9 p-0"
                          onClick={() => deleteMutation.mutate(inv.id)}
                          data-testid={`button-delete-invoice-${inv.id}`}
                        >
                          <Trash2 className="w-4 h-4" />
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
    </div>
  );
}
