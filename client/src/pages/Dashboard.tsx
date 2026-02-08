import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useLeaves, useCreateLeave, useDeleteLeave } from "@/hooks/use-leaves";
import { 
  Button, Card, Dialog, DialogContent, DialogHeader, 
  DialogTitle, DialogTrigger, Input, Label, Tabs, 
  TabsContent, TabsList, TabsTrigger 
} from "@/components/ui/custom-ui";
import { 
  Calendar as CalendarIcon, 
  Plus, 
  Trash2, 
  LogOut, 
  User, 
  Clock, 
  CheckCircle2, 
  AlertCircle 
} from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertLeaveSchema, type InsertLeave } from "@shared/schema";
import { Link } from "wouter";

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { data: leaves, isLoading: leavesLoading } = useLeaves();
  const { mutate: createLeave, isPending: isCreating } = useCreateLeave();
  const { mutate: deleteLeave, isPending: isDeleting } = useDeleteLeave();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const { toast } = useToast();

  const form = useForm<InsertLeave>({
    resolver: zodResolver(insertLeaveSchema),
    defaultValues: {
      type: "PAID",
      reason: "",
      // Date defaults to undefined or today
    }
  });

  const onSubmit = (data: InsertLeave) => {
    createLeave(data, {
      onSuccess: () => {
        setIsDialogOpen(false);
        form.reset();
      }
    });
  };

  const handleLogout = () => {
    logout();
    toast({ title: "Logged out successfully" });
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-gray-50/50 dark:bg-gray-900/50">
      {/* Top Navigation */}
      <header className="bg-background border-b sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 p-2 rounded-lg">
              <CalendarIcon className="w-5 h-5 text-primary" />
            </div>
            <h1 className="font-display font-bold text-xl tracking-tight">WorkFlow</h1>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="hidden md:flex items-center gap-2 text-sm text-muted-foreground bg-secondary/50 px-3 py-1.5 rounded-full">
              <User className="w-4 h-4" />
              <span>{user.email}</span>
            </div>
            
            {user.isAdmin && (
              <Link href="/admin">
                <Button variant="outline" className="gap-2">
                  <ShieldIcon className="w-4 h-4" />
                  Admin
                </Button>
              </Link>
            )}
            
            <Button variant="ghost" size="sm" onClick={handleLogout} className="text-muted-foreground hover:text-destructive">
              <LogOut className="w-4 h-4 md:mr-2" />
              <span className="hidden md:inline">Sign Out</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Welcome Section */}
        <div className="mb-8 animate-enter">
          <h2 className="text-3xl font-display font-bold text-foreground">
            Welcome back, {user.firstName || 'Employee'}
          </h2>
          <p className="text-muted-foreground mt-1">Here's your leave summary for this year.</p>
        </div>

        {/* Balance Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <Card className="p-6 bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-lg shadow-blue-500/20 border-none relative overflow-hidden group">
            <div className="absolute right-0 top-0 p-32 bg-white/10 rounded-full translate-x-12 -translate-y-12 blur-2xl group-hover:bg-white/20 transition-all duration-500" />
            <div className="relative z-10">
              <p className="text-blue-100 font-medium mb-1 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> Paid Leave Balance
              </p>
              <div className="text-5xl font-display font-bold">{user.paidLeaveBalance}</div>
              <p className="text-blue-100 text-sm mt-4 opacity-80">Days remaining this year</p>
            </div>
          </Card>

          <Card className="p-6 bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-lg shadow-violet-500/20 border-none relative overflow-hidden group">
            <div className="absolute right-0 top-0 p-32 bg-white/10 rounded-full translate-x-12 -translate-y-12 blur-2xl group-hover:bg-white/20 transition-all duration-500" />
            <div className="relative z-10">
              <p className="text-violet-100 font-medium mb-1 flex items-center gap-2">
                <Clock className="w-4 h-4" /> Floating Leave Balance
              </p>
              <div className="text-5xl font-display font-bold">{user.floatingLeaveBalance}</div>
              <p className="text-violet-100 text-sm mt-4 opacity-80">Flexible days available</p>
            </div>
          </Card>
        </div>

        {/* Actions & History */}
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold font-display">Leave History</h3>
            
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2 shadow-lg shadow-primary/25">
                  <Plus className="w-4 h-4" />
                  Apply for Leave
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Request Time Off</DialogTitle>
                </DialogHeader>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 mt-4">
                  <div className="space-y-2">
                    <Label>Leave Type</Label>
                    <div className="flex gap-4">
                      {["PAID", "FLOATING"].map((type) => (
                        <label key={type} className={`
                          flex-1 cursor-pointer rounded-lg border p-4 text-center transition-all
                          ${form.watch("type") === type 
                            ? "border-primary bg-primary/5 ring-1 ring-primary" 
                            : "hover:bg-accent hover:border-accent-foreground/20"}
                        `}>
                          <input 
                            type="radio" 
                            value={type} 
                            className="sr-only"
                            {...form.register("type")} 
                          />
                          <span className="font-semibold text-sm">{type === "PAID" ? "Paid Leave" : "Floating Leave"}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="date">Date</Label>
                    <Input 
                      id="date" 
                      type="date" 
                      className="w-full"
                      {...form.register("date")} 
                    />
                    {form.formState.errors.date && (
                      <span className="text-xs text-destructive">{form.formState.errors.date.message}</span>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="reason">Reason (Optional)</Label>
                    <textarea
                      id="reason"
                      className="flex min-h-[80px] w-full rounded-lg border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                      placeholder="Why do you need this leave?"
                      {...form.register("reason")}
                    />
                  </div>

                  <div className="flex justify-end pt-4">
                    <Button type="button" variant="ghost" onClick={() => setIsDialogOpen(false)} className="mr-2">
                      Cancel
                    </Button>
                    <Button type="submit" disabled={isCreating}>
                      {isCreating ? "Submitting..." : "Submit Request"}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          <Card className="overflow-hidden border border-border/50 bg-white/50 backdrop-blur-sm">
            {leavesLoading ? (
              <div className="p-8 text-center text-muted-foreground">Loading leaves...</div>
            ) : leaves?.length === 0 ? (
              <div className="p-12 flex flex-col items-center justify-center text-center">
                <div className="bg-muted p-4 rounded-full mb-4">
                  <AlertCircle className="w-8 h-8 text-muted-foreground" />
                </div>
                <h4 className="text-lg font-semibold mb-2">No leaves found</h4>
                <p className="text-muted-foreground">You haven't applied for any leaves yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 border-b">
                    <tr>
                      <th className="px-6 py-4 text-left font-medium text-muted-foreground">Date</th>
                      <th className="px-6 py-4 text-left font-medium text-muted-foreground">Type</th>
                      <th className="px-6 py-4 text-left font-medium text-muted-foreground">Reason</th>
                      <th className="px-6 py-4 text-right font-medium text-muted-foreground">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {leaves?.map((leave) => (
                      <tr key={leave.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-6 py-4 font-medium">
                          {format(new Date(leave.date), 'PPP')}
                        </td>
                        <td className="px-6 py-4">
                          <span className={`
                            inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold
                            ${leave.type === 'PAID' 
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' 
                              : 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300'}
                          `}>
                            {leave.type}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-muted-foreground max-w-md truncate">
                          {leave.reason || "-"}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <Button 
                            variant="destructive" 
                            size="sm" 
                            className="h-8 w-8 p-0 rounded-full"
                            onClick={() => deleteLeave(leave.id)}
                            disabled={isDeleting}
                            title="Cancel Leave"
                          >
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
      </main>
    </div>
  );
}

function ShieldIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
    </svg>
  );
}
