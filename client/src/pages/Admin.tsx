import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useUsers, useCreateUser, useUpdateUser, useDeleteUser } from "@/hooks/use-users";
import { useLeaves, useDeleteLeave } from "@/hooks/use-leaves";
import { useSettings, useUpdateSettings } from "@/hooks/use-settings";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Button, Card, Dialog, DialogContent, DialogHeader,
  DialogTitle, DialogTrigger, Input, Label, Tabs, TabsContent,
  TabsList, TabsTrigger
} from "@/components/ui/custom-ui";
import {
  Users, Calendar, Settings, Trash2, Edit2,
  ShieldCheck, ChevronLeft, UserPlus, FileText, TrendingUp, Upload
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { format } from "date-fns";
import { type User } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";

export default function Admin() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();

  if (!user?.isAdmin) {
    setLocation("/");
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50/50 dark:bg-gray-900/50 flex flex-col">
      <header className="bg-background border-b sticky top-0 z-30 px-6 py-4 flex items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-4">
          <Link href="/">
            <Button variant="ghost" className="h-9 w-9 p-0" data-testid="button-back">
              <ChevronLeft className="w-5 h-5" />
            </Button>
          </Link>
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>
        </div>
        <div className="text-xs text-muted-foreground bg-accent/50 px-3 py-1 rounded-md">
          Administrator Mode
        </div>
      </header>

      <main className="flex-1 p-6 max-w-7xl mx-auto w-full">
        <Tabs defaultValue="employees" className="w-full">
          <TabsList className="mb-8 w-full sm:w-auto grid grid-cols-5 sm:flex">
            <TabsTrigger value="employees" className="flex items-center gap-2 px-4" data-testid="tab-employees">
              <Users className="w-4 h-4" /> Employees
            </TabsTrigger>
            <TabsTrigger value="leaves" className="flex items-center gap-2 px-4" data-testid="tab-leaves">
              <Calendar className="w-4 h-4" /> Leaves
            </TabsTrigger>
            <TabsTrigger value="payslips" className="flex items-center gap-2 px-4" data-testid="tab-payslips">
              <FileText className="w-4 h-4" /> Payslips
            </TabsTrigger>
            <TabsTrigger value="revisions" className="flex items-center gap-2 px-4" data-testid="tab-revisions">
              <TrendingUp className="w-4 h-4" /> Revisions
            </TabsTrigger>
            <TabsTrigger value="settings" className="flex items-center gap-2 px-4" data-testid="tab-settings">
              <Settings className="w-4 h-4" /> Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="employees">
            <EmployeesTab />
          </TabsContent>

          <TabsContent value="leaves">
            <LeavesTab />
          </TabsContent>

          <TabsContent value="payslips">
            <PayslipsAdminTab />
          </TabsContent>

          <TabsContent value="revisions">
            <SalaryRevisionsAdminTab />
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
  const { data: usersList, isLoading } = useUsers();
  const { mutate: deleteUser } = useDeleteUser();
  const { mutate: updateUser } = useUpdateUser();
  const createUserMutation = useCreateUser();
  const [editingUser, setEditingUser] = useState<(Omit<User, "password"> & { password?: string }) | null>(null);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);

  const [newEmployee, setNewEmployee] = useState({
    username: "",
    password: "",
    employeeId: "",
    firstName: "",
    lastName: "",
    email: "",
  });

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createUserMutation.mutateAsync(newEmployee);
      setIsAddDialogOpen(false);
      setNewEmployee({ username: "", password: "", employeeId: "", firstName: "", lastName: "", email: "" });
    } catch {
    }
  };

  if (isLoading) return <div className="p-8 text-center text-muted-foreground">Loading users...</div>;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h3 className="text-lg font-semibold">Employee Directory</h3>
          <p className="text-sm text-muted-foreground">Manage employee accounts, roles, and leave balances</p>
        </div>

        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2" data-testid="button-add-employee">
              <UserPlus className="w-4 h-4" />
              Add Employee
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add New Employee</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleAddEmployee} className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label>Employee ID</Label>
                <Input
                  data-testid="input-new-employeeid"
                  value={newEmployee.employeeId}
                  onChange={(e) => setNewEmployee({ ...newEmployee, employeeId: e.target.value })}
                  required
                  placeholder="EMP001"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>First Name</Label>
                  <Input
                    data-testid="input-new-firstname"
                    value={newEmployee.firstName}
                    onChange={(e) => setNewEmployee({ ...newEmployee, firstName: e.target.value })}
                    required
                    placeholder="John"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Last Name</Label>
                  <Input
                    data-testid="input-new-lastname"
                    value={newEmployee.lastName}
                    onChange={(e) => setNewEmployee({ ...newEmployee, lastName: e.target.value })}
                    required
                    placeholder="Doe"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Username</Label>
                <Input
                  data-testid="input-new-username"
                  value={newEmployee.username}
                  onChange={(e) => setNewEmployee({ ...newEmployee, username: e.target.value })}
                  required
                  placeholder="johndoe"
                  minLength={3}
                />
              </div>
              <div className="space-y-2">
                <Label>Password</Label>
                <Input
                  data-testid="input-new-password"
                  type="password"
                  value={newEmployee.password}
                  onChange={(e) => setNewEmployee({ ...newEmployee, password: e.target.value })}
                  required
                  placeholder="Minimum 6 characters"
                  minLength={6}
                />
              </div>
              <div className="space-y-2">
                <Label>Email (Optional)</Label>
                <Input
                  data-testid="input-new-email"
                  type="email"
                  value={newEmployee.email}
                  onChange={(e) => setNewEmployee({ ...newEmployee, email: e.target.value })}
                  placeholder="john@company.com"
                />
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="ghost" onClick={() => setIsAddDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createUserMutation.isPending} data-testid="button-submit-employee">
                  {createUserMutation.isPending ? "Adding..." : "Add Employee"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="table-employees">
            <thead className="bg-muted/50 border-b">
              <tr>
                <th className="px-6 py-4 text-left font-medium text-muted-foreground">Emp ID</th>
                <th className="px-6 py-4 text-left font-medium text-muted-foreground">Employee</th>
                <th className="px-6 py-4 text-left font-medium text-muted-foreground">Username</th>
                <th className="px-6 py-4 text-left font-medium text-muted-foreground">Role</th>
                <th className="px-6 py-4 text-left font-medium text-muted-foreground">Paid Bal.</th>
                <th className="px-6 py-4 text-left font-medium text-muted-foreground">Float Bal.</th>
                <th className="px-6 py-4 text-right font-medium text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {usersList?.map((u: any) => (
                <tr key={u.id} className="hover:bg-muted/30 transition-colors" data-testid={`row-user-${u.id}`}>
                  <td className="px-6 py-4 font-mono text-xs">
                    {u.employeeId || "-"}
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium">{u.firstName} {u.lastName}</div>
                    <div className="text-muted-foreground text-xs">{u.email || "-"}</div>
                  </td>
                  <td className="px-6 py-4 text-muted-foreground">{u.username}</td>
                  <td className="px-6 py-4">
                    {u.isAdmin ? (
                      <span className="inline-flex items-center gap-1 bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 px-2 py-1 rounded-md text-xs font-semibold">
                        <ShieldCheck className="w-3 h-3" /> Admin
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 bg-muted text-muted-foreground px-2 py-1 rounded-md text-xs font-medium">
                        Employee
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 font-mono">{u.paidLeaveBalance}</td>
                  <td className="px-6 py-4 font-mono">{u.floatingLeaveBalance}</td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" className="h-9 w-9 p-0" onClick={() => setEditingUser(u)} data-testid={`button-edit-user-${u.id}`}>
                        <Edit2 className="w-4 h-4" />
                      </Button>
                      <Button variant="destructive" className="h-9 w-9 p-0" onClick={() => deleteUser(u.id)} data-testid={`button-delete-user-${u.id}`}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {(!usersList || usersList.length === 0) && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-muted-foreground">
                    No employees found. Add your first employee above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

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
                  employeeId: formData.get("employeeId") as string,
                  firstName: formData.get("firstName") as string,
                  lastName: formData.get("lastName") as string,
                  isAdmin: formData.get("role") === "admin",
                  paidLeaveBalance: Number(formData.get("paid")),
                  floatingLeaveBalance: Number(formData.get("floating")),
                  dateOfJoining: (formData.get("dateOfJoining") as string) || undefined,
                  designation: (formData.get("designation") as string) || undefined,
                  uan: (formData.get("uan") as string) || undefined,
                }, { onSuccess: () => setEditingUser(null) });
              }}
              className="space-y-4 mt-4"
            >
              <div className="space-y-2">
                <Label>Employee ID</Label>
                <Input name="employeeId" defaultValue={editingUser.employeeId || ""} data-testid="input-edit-employeeid" placeholder="EMP001" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>First Name</Label>
                  <Input name="firstName" defaultValue={editingUser.firstName || ""} data-testid="input-edit-firstname" />
                </div>
                <div className="space-y-2">
                  <Label>Last Name</Label>
                  <Input name="lastName" defaultValue={editingUser.lastName || ""} data-testid="input-edit-lastname" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Role</Label>
                <select
                  name="role"
                  defaultValue={editingUser.isAdmin ? "admin" : "user"}
                  className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="select-role"
                >
                  <option value="user">Employee</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Designation</Label>
                  <Input name="designation" defaultValue={editingUser.designation || ""} data-testid="input-edit-designation" placeholder="Software Engineer" />
                </div>
                <div className="space-y-2">
                  <Label>Date of Joining</Label>
                  <Input name="dateOfJoining" defaultValue={editingUser.dateOfJoining || ""} data-testid="input-edit-doj" placeholder="25-08-2025" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>UAN</Label>
                <Input name="uan" defaultValue={editingUser.uan || ""} data-testid="input-edit-uan" placeholder="102265145245" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Paid Balance</Label>
                  <Input name="paid" type="number" step="0.01" defaultValue={editingUser.paidLeaveBalance} data-testid="input-edit-paid" />
                </div>
                <div className="space-y-2">
                  <Label>Floating Balance</Label>
                  <Input name="floating" type="number" step="0.01" defaultValue={editingUser.floatingLeaveBalance} data-testid="input-edit-floating" />
                </div>
              </div>
              <div className="flex justify-end pt-4">
                <Button type="submit" data-testid="button-save-edit">Save Changes</Button>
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
  const { mutate: deleteLeave } = useDeleteLeave();

  if (isLoading) return <div className="p-8 text-center text-muted-foreground">Loading leaves...</div>;

  return (
    <Card className="overflow-hidden">
      <div className="p-4 border-b bg-muted/30">
        <h3 className="font-semibold">All Leave Requests</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm" data-testid="table-all-leaves">
          <thead className="bg-muted/50 border-b">
            <tr>
              <th className="px-6 py-4 text-left font-medium text-muted-foreground">Employee</th>
              <th className="px-6 py-4 text-left font-medium text-muted-foreground">Date</th>
              <th className="px-6 py-4 text-left font-medium text-muted-foreground">Type</th>
              <th className="px-6 py-4 text-left font-medium text-muted-foreground">Reason</th>
              <th className="px-6 py-4 text-right font-medium text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {leaves?.map((leave: any) => (
              <tr key={leave.id} className="hover:bg-muted/30 transition-colors">
                <td className="px-6 py-4 font-medium">
                  {leave.user?.firstName} {leave.user?.lastName}
                </td>
                <td className="px-6 py-4">
                  {format(new Date(leave.date), 'PPP')}
                </td>
                <td className="px-6 py-4">
                  <span className={`
                    inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold
                    ${leave.type === 'PAID'
                      ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300'
                      : 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300'}
                  `}>
                    {leave.type === 'PAID' ? 'Paid Leave' : 'Floating Leave'}
                  </span>
                </td>
                <td className="px-6 py-4 text-muted-foreground">
                  {leave.reason || "-"}
                </td>
                <td className="px-6 py-4 text-right">
                  <Button
                    variant="destructive"
                    className="h-8 w-8 p-0 rounded-full"
                    onClick={() => deleteLeave(leave.id)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </td>
              </tr>
            ))}
            {(!leaves || leaves.length === 0) && (
              <tr>
                <td colSpan={5} className="p-8 text-center text-muted-foreground">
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

function PayslipsAdminTab() {
  const { data: usersList } = useUsers();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const { data: allPayslips, isLoading } = useQuery<any[]>({
    queryKey: ["/api/payslips"],
    queryFn: async () => {
      const res = await fetch("/api/payslips", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch payslips");
      return res.json();
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const res = await fetch("/api/payslips", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Upload failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/payslips"] });
      setIsUploadOpen(false);
      toast({ title: "Payslip uploaded successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Upload failed", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/payslips/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Delete failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/payslips"] });
      toast({ title: "Payslip deleted" });
    },
  });

  const handleUpload = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    uploadMutation.mutate(formData);
  };

  const nonAdminUsers = usersList?.filter((u: any) => !u.isAdmin) || [];

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h3 className="text-lg font-semibold">Payslip Management</h3>
          <p className="text-sm text-muted-foreground">Upload and manage employee payslips</p>
        </div>

        <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2" data-testid="button-upload-payslip">
              <Upload className="w-4 h-4" />
              Upload Payslip
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Upload Payslip</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleUpload} className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label>Employee</Label>
                <select
                  name="userId"
                  required
                  className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="select-payslip-user"
                >
                  <option value="">Select employee...</option>
                  {nonAdminUsers.map((u: any) => (
                    <option key={u.id} value={u.id}>
                      {u.firstName} {u.lastName} ({u.employeeId || u.username})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Title</Label>
                <Input name="title" required placeholder="January 2026 Payslip" data-testid="input-payslip-title" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Month</Label>
                  <select
                    name="month"
                    required
                    className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    data-testid="select-payslip-month"
                  >
                    {["01","02","03","04","05","06","07","08","09","10","11","12"].map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>Year</Label>
                  <Input name="year" required defaultValue="2026" data-testid="input-payslip-year" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>File (PDF, image, etc.)</Label>
                <Input name="file" type="file" required data-testid="input-payslip-file" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" />
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="ghost" onClick={() => setIsUploadOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={uploadMutation.isPending} data-testid="button-submit-payslip">
                  {uploadMutation.isPending ? "Uploading..." : "Upload"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading...</div>
        ) : !allPayslips || allPayslips.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">No payslips uploaded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="table-admin-payslips">
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Employee</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Title</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Period</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">File</th>
                  <th className="px-6 py-4 text-right font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {allPayslips.map((p: any) => (
                  <tr key={p.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 font-medium">
                      {p.user ? `${p.user.firstName} ${p.user.lastName}` : "-"}
                    </td>
                    <td className="px-6 py-4">{p.title}</td>
                    <td className="px-6 py-4 text-muted-foreground">{p.month}/{p.year}</td>
                    <td className="px-6 py-4 text-muted-foreground text-xs">{p.fileName}</td>
                    <td className="px-6 py-4 text-right">
                      <Button variant="destructive" className="h-8 w-8 p-0 rounded-full" onClick={() => deleteMutation.mutate(p.id)}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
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

function SalaryRevisionsAdminTab() {
  const { data: usersList } = useUsers();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const { data: allRevisions, isLoading } = useQuery<any[]>({
    queryKey: ["/api/salary-revisions"],
    queryFn: async () => {
      const res = await fetch("/api/salary-revisions", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch salary revisions");
      return res.json();
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const res = await fetch("/api/salary-revisions", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Upload failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/salary-revisions"] });
      setIsUploadOpen(false);
      toast({ title: "Salary revision uploaded successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Upload failed", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/salary-revisions/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Delete failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/salary-revisions"] });
      toast({ title: "Salary revision deleted" });
    },
  });

  const handleUpload = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    uploadMutation.mutate(formData);
  };

  const nonAdminUsers = usersList?.filter((u: any) => !u.isAdmin) || [];

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h3 className="text-lg font-semibold">Salary Revision Management</h3>
          <p className="text-sm text-muted-foreground">Upload and manage salary revision documents</p>
        </div>

        <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2" data-testid="button-upload-revision">
              <Upload className="w-4 h-4" />
              Upload Revision
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Upload Salary Revision</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleUpload} className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label>Employee</Label>
                <select
                  name="userId"
                  required
                  className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="select-revision-user"
                >
                  <option value="">Select employee...</option>
                  {nonAdminUsers.map((u: any) => (
                    <option key={u.id} value={u.id}>
                      {u.firstName} {u.lastName} ({u.employeeId || u.username})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Title</Label>
                <Input name="title" required placeholder="Annual Revision 2026" data-testid="input-revision-title" />
              </div>
              <div className="space-y-2">
                <Label>Effective Date</Label>
                <Input name="effectiveDate" type="date" required data-testid="input-revision-date" />
              </div>
              <div className="space-y-2">
                <Label>File (PDF, image, etc.)</Label>
                <Input name="file" type="file" required data-testid="input-revision-file" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" />
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="ghost" onClick={() => setIsUploadOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={uploadMutation.isPending} data-testid="button-submit-revision">
                  {uploadMutation.isPending ? "Uploading..." : "Upload"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading...</div>
        ) : !allRevisions || allRevisions.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">No salary revisions uploaded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="table-admin-revisions">
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Employee</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Title</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Effective Date</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">File</th>
                  <th className="px-6 py-4 text-right font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {allRevisions.map((r: any) => (
                  <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-6 py-4 font-medium">
                      {r.user ? `${r.user.firstName} ${r.user.lastName}` : "-"}
                    </td>
                    <td className="px-6 py-4">{r.title}</td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {format(new Date(r.effectiveDate), 'PPP')}
                    </td>
                    <td className="px-6 py-4 text-muted-foreground text-xs">{r.fileName}</td>
                    <td className="px-6 py-4 text-right">
                      <Button variant="destructive" className="h-8 w-8 p-0 rounded-full" onClick={() => deleteMutation.mutate(r.id)}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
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

function SettingsTab() {
  const { data: settings, isLoading } = useSettings();
  const { mutate: updateSettings, isPending } = useUpdateSettings();

  if (isLoading) return <div className="p-8 text-center text-muted-foreground">Loading settings...</div>;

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
                  step="0.01"
                  defaultValue={settings?.monthlyPaidLeaveAccrual}
                  min="0"
                  data-testid="input-monthly-accrual"
                />
                <span className="text-sm text-muted-foreground w-12">days</span>
              </div>
              <p className="text-xs text-muted-foreground">Added to every employee's balance each month.</p>
            </div>

            <div className="space-y-2">
              <Label>Yearly Floating Allowance</Label>
              <div className="flex items-center gap-2">
                <Input
                  name="yearly"
                  type="number"
                  step="0.01"
                  defaultValue={settings?.yearlyFloatingLeaveAllowance}
                  min="0"
                  data-testid="input-yearly-floating"
                />
                <span className="text-sm text-muted-foreground w-12">days</span>
              </div>
              <p className="text-xs text-muted-foreground">Reset for every employee at the start of the year.</p>
            </div>
          </div>

          <div className="pt-4 border-t flex justify-end">
            <Button type="submit" disabled={isPending} data-testid="button-save-settings">
              {isPending ? "Saving..." : "Save Configuration"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
