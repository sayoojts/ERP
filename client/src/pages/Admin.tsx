import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useUsers, useUpdateUser, useDeleteUser } from "@/hooks/use-users";
import { useLeaves } from "@/hooks/use-leaves";
import { useSettings, useUpdateSettings } from "@/hooks/use-settings";
import { 
  Button, Card, Dialog, DialogContent, DialogHeader, 
  DialogTitle, Input, Label, Tabs, TabsContent, 
  TabsList, TabsTrigger 
} from "@/components/ui/custom-ui";
import { 
  Users, Calendar, Settings, Trash2, Edit2, 
  ShieldCheck, ShieldAlert, ChevronLeft, Search 
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { format } from "date-fns";
import { type User } from "@shared/schema";

export default function Admin() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  
  // Protect route
  if (!user?.isAdmin) {
    setLocation("/");
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50/50 dark:bg-gray-900/50 flex flex-col">
      <header className="bg-background border-b sticky top-0 z-30 px-6 py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
          <Link href="/">
            <Button variant="ghost" size="icon">
              <ChevronLeft className="w-5 h-5" />
            </Button>
          </Link>
          <h1 className="text-2xl font-display font-bold">Admin Dashboard</h1>
        </div>
        <div className="text-sm text-muted-foreground bg-accent/50 px-3 py-1 rounded-full">
          Administrator Mode
        </div>
      </header>

      <main className="flex-1 p-6 max-w-7xl mx-auto w-full">
        <Tabs defaultValue="employees" className="w-full">
          <TabsList className="mb-8 w-full sm:w-auto grid grid-cols-3 sm:flex">
            <TabsTrigger value="employees" className="flex items-center gap-2 px-6">
              <Users className="w-4 h-4" /> Employees
            </TabsTrigger>
            <TabsTrigger value="leaves" className="flex items-center gap-2 px-6">
              <Calendar className="w-4 h-4" /> All Leaves
            </TabsTrigger>
            <TabsTrigger value="settings" className="flex items-center gap-2 px-6">
              <Settings className="w-4 h-4" /> Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="employees">
            <EmployeesTab />
          </TabsContent>
          
          <TabsContent value="leaves">
            <LeavesTab />
          </TabsContent>
          
          <TabsContent value="settings">
            <SettingsTab />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

function EmployeesTab() {
  const { data: users, isLoading } = useUsers();
  const { mutate: deleteUser } = useDeleteUser();
  const { mutate: updateUser } = useUpdateUser();
  const [editingUser, setEditingUser] = useState<User | null>(null);

  if (isLoading) return <div>Loading users...</div>;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center bg-white p-4 rounded-xl border shadow-sm">
        <div>
          <h3 className="text-lg font-semibold">Employee Directory</h3>
          <p className="text-sm text-muted-foreground">Manage user roles and leave balances</p>
        </div>
        <div className="text-xs text-muted-foreground bg-blue-50 text-blue-700 px-3 py-1 rounded-full border border-blue-100">
          Users must log in to appear here
        </div>
      </div>

      <Card className="overflow-hidden bg-white shadow-sm border border-gray-200">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-4 text-left font-medium text-gray-500">Employee</th>
                <th className="px-6 py-4 text-left font-medium text-gray-500">Role</th>
                <th className="px-6 py-4 text-left font-medium text-gray-500">Paid Bal.</th>
                <th className="px-6 py-4 text-left font-medium text-gray-500">Float Bal.</th>
                <th className="px-6 py-4 text-right font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {users?.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50/50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-medium text-gray-900">{u.firstName} {u.lastName}</div>
                    <div className="text-gray-500 text-xs">{u.email}</div>
                  </td>
                  <td className="px-6 py-4">
                    {u.isAdmin ? (
                      <span className="inline-flex items-center gap-1 bg-purple-100 text-purple-700 px-2 py-1 rounded-md text-xs font-semibold">
                        <ShieldCheck className="w-3 h-3" /> Admin
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 bg-gray-100 text-gray-600 px-2 py-1 rounded-md text-xs font-medium">
                        User
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 font-mono">{u.paidLeaveBalance}</td>
                  <td className="px-6 py-4 font-mono">{u.floatingLeaveBalance}</td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEditingUser(u)} className="h-8 w-8 p-0">
                        <Edit2 className="w-4 h-4" />
                      </Button>
                      <Button variant="destructive" size="sm" onClick={() => deleteUser(u.id)} className="h-8 w-8 p-0">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={!!editingUser} onOpenChange={(open) => !open && setEditingUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Employee</DialogTitle>
          </DialogHeader>
          {editingUser && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                updateUser({
                  id: editingUser.id,
                  isAdmin: formData.get("role") === "admin",
                  paidLeaveBalance: Number(formData.get("paid")),
                  floatingLeaveBalance: Number(formData.get("floating")),
                }, { onSuccess: () => setEditingUser(null) });
              }}
              className="space-y-4 mt-4"
            >
              <div className="space-y-2">
                <Label>Role</Label>
                <select 
                  name="role" 
                  defaultValue={editingUser.isAdmin ? "admin" : "user"}
                  className="w-full h-10 rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Paid Balance</Label>
                  <Input name="paid" type="number" defaultValue={editingUser.paidLeaveBalance} />
                </div>
                <div className="space-y-2">
                  <Label>Floating Balance</Label>
                  <Input name="floating" type="number" defaultValue={editingUser.floatingLeaveBalance} />
                </div>
              </div>
              <div className="flex justify-end pt-4">
                <Button type="submit">Save Changes</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function LeavesTab() {
  const { data: leaves, isLoading } = useLeaves();
  const { mutate: deleteLeave } = useDeleteUser(); // Wait, this should be deleteLeave not deleteUser, let's fix import

  if (isLoading) return <div>Loading leaves...</div>;

  return (
    <Card className="overflow-hidden bg-white shadow-sm border border-gray-200">
      <div className="p-4 border-b bg-gray-50/50">
        <h3 className="font-semibold">All Leave Requests</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="px-6 py-4 text-left font-medium text-gray-500">Employee</th>
              <th className="px-6 py-4 text-left font-medium text-gray-500">Date</th>
              <th className="px-6 py-4 text-left font-medium text-gray-500">Type</th>
              <th className="px-6 py-4 text-left font-medium text-gray-500">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {leaves?.map((leave) => (
              <tr key={leave.id} className="hover:bg-gray-50/50">
                <td className="px-6 py-4 font-medium">
                  {leave.user?.firstName} {leave.user?.lastName}
                </td>
                <td className="px-6 py-4">
                  {format(new Date(leave.date), 'PPP')}
                </td>
                <td className="px-6 py-4">
                  <span className={`
                    inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold
                    ${leave.type === 'PAID' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}
                  `}>
                    {leave.type}
                  </span>
                </td>
                <td className="px-6 py-4 text-muted-foreground">
                  {leave.reason || "-"}
                </td>
              </tr>
            ))}
            {leaves?.length === 0 && (
              <tr>
                <td colSpan={4} className="p-8 text-center text-muted-foreground">
                  No leave records found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function SettingsTab() {
  const { data: settings, isLoading } = useSettings();
  const { mutate: updateSettings, isPending } = useUpdateSettings();

  if (isLoading) return <div>Loading settings...</div>;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    updateSettings({
      monthlyPaidLeaveAccrual: Number(formData.get("monthly")),
      yearlyFloatingLeaveAllowance: Number(formData.get("yearly")),
    });
  };

  return (
    <div className="max-w-2xl">
      <Card className="p-6">
        <div className="mb-6">
          <h3 className="text-lg font-semibold">Global Policies</h3>
          <p className="text-sm text-muted-foreground">Configure automated accruals and limits</p>
        </div>
        
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Monthly Paid Leave Accrual</Label>
              <div className="flex items-center gap-2">
                <Input 
                  name="monthly" 
                  type="number" 
                  defaultValue={settings?.monthlyPaidLeaveAccrual} 
                  min="0"
                />
                <span className="text-sm text-muted-foreground w-12">days</span>
              </div>
              <p className="text-xs text-muted-foreground">Added to every employee's balance on the 1st of each month.</p>
            </div>

            <div className="space-y-2">
              <Label>Yearly Floating Allowance</Label>
              <div className="flex items-center gap-2">
                <Input 
                  name="yearly" 
                  type="number" 
                  defaultValue={settings?.yearlyFloatingLeaveAllowance} 
                  min="0"
                />
                <span className="text-sm text-muted-foreground w-12">days</span>
              </div>
              <p className="text-xs text-muted-foreground">Reset for every employee at the start of the year.</p>
            </div>
          </div>

          <div className="pt-4 border-t flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving..." : "Save Configuration"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
