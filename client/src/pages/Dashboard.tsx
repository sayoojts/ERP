import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  Button, Card
} from "@/components/ui/custom-ui";
import {
  Building2,
  CalendarDays,
  FileText,
  TrendingUp,
  UserCog,
  LogOut,
  Shield,
  ChevronLeft,
  ChevronRight,
  Menu,
  BookOpen,
  Receipt,
  Wallet
} from "lucide-react";
import { Link } from "wouter";
import { useToast } from "@/hooks/use-toast";
import AttendancePage from "./AttendancePage";
import PayslipsPage from "./PayslipsPage";
import SalaryRevisionsPage from "./SalaryRevisionsPage";
import AccountPage from "./AccountPage";
import PoliciesPage from "./PoliciesPage";
import InvoicesPage from "./InvoicesPage";
import PayrollPage from "./PayrollPage";

type Section = "attendance" | "payslips" | "salary-revisions" | "policies" | "invoices" | "payroll" | "account";

const navItems: { key: Section; label: string; icon: typeof CalendarDays; adminOnly?: boolean }[] = [
  { key: "attendance", label: "Attendance Management", icon: CalendarDays },
  { key: "payslips", label: "Payslips", icon: FileText },
  { key: "salary-revisions", label: "Salary Revisions", icon: TrendingUp },
  { key: "policies", label: "Policies", icon: BookOpen },
  { key: "payroll", label: "Payroll", icon: Wallet, adminOnly: true },
  { key: "invoices", label: "Invoices", icon: Receipt, adminOnly: true },
  { key: "account", label: "Account", icon: UserCog },
];

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const [activeSection, setActiveSection] = useState<Section>("attendance");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    toast({ title: "Logged out successfully" });
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-gray-50/50 dark:bg-gray-900/50 flex">
      <aside
        className={`
          fixed inset-y-0 left-0 z-40 bg-background border-r flex flex-col transition-all duration-300
          ${mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"}
          lg:translate-x-0 lg:static
          ${sidebarCollapsed ? "lg:w-16" : "lg:w-64"}
        `}
      >
        <div className={`h-16 border-b flex items-center gap-3 px-4 ${sidebarCollapsed ? "justify-center" : ""}`}>
          <div className="bg-primary/10 p-2 rounded-md flex-shrink-0">
            <Building2 className="w-5 h-5 text-primary" />
          </div>
          {!sidebarCollapsed && (
            <h1 className="font-bold text-lg tracking-tight whitespace-nowrap" data-testid="text-app-title">Stepwise ERP</h1>
          )}
        </div>

        <nav className="flex-1 py-4 space-y-1 px-2">
          {navItems.filter(item => !item.adminOnly || user.isAdmin).map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.key;
            return (
              <button
                key={item.key}
                onClick={() => {
                  setActiveSection(item.key);
                  setMobileSidebarOpen(false);
                }}
                data-testid={`nav-${item.key}`}
                className={`
                  w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors
                  ${isActive
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"}
                  ${sidebarCollapsed ? "justify-center" : ""}
                `}
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="border-t p-2 space-y-1">
          {user.isAdmin && (
            <Link href="/admin">
              <button
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground transition-colors ${sidebarCollapsed ? "justify-center" : ""}`}
                data-testid="link-admin"
              >
                <Shield className="w-5 h-5 flex-shrink-0" />
                {!sidebarCollapsed && <span>Admin Panel</span>}
              </button>
            </Link>
          )}
          <button
            onClick={handleLogout}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors ${sidebarCollapsed ? "justify-center" : ""}`}
            data-testid="button-logout"
          >
            <LogOut className="w-5 h-5 flex-shrink-0" />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>

        <button
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="hidden lg:flex items-center justify-center h-10 border-t text-muted-foreground hover:text-foreground transition-colors"
          data-testid="button-collapse-sidebar"
        >
          {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </aside>

      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-30 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-background border-b sticky top-0 z-20 flex items-center justify-between px-4 sm:px-6 gap-4">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 rounded-md hover:bg-accent transition-colors"
              onClick={() => setMobileSidebarOpen(true)}
              data-testid="button-mobile-menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-semibold capitalize" data-testid="text-section-title">
              {navItems.find(n => n.key === activeSection)?.label}
            </h2>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="hidden sm:flex items-center gap-2 text-sm text-muted-foreground bg-secondary/50 px-3 py-1.5 rounded-md">
              <UserCog className="w-4 h-4" />
              <span data-testid="text-username">{user.firstName || user.username}</span>
              {user.employeeId && (
                <span className="text-xs opacity-70">({user.employeeId})</span>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-auto p-4 sm:p-6 lg:p-8">
          {activeSection === "attendance" && <AttendancePage />}
          {activeSection === "payslips" && <PayslipsPage />}
          {activeSection === "salary-revisions" && <SalaryRevisionsPage />}
          {activeSection === "policies" && <PoliciesPage />}
          {activeSection === "payroll" && user.isAdmin && <PayrollPage />}
          {activeSection === "invoices" && user.isAdmin && <InvoicesPage />}
          {activeSection === "account" && <AccountPage />}
        </main>
      </div>
    </div>
  );
}
