import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/custom-ui";
import { ArrowRight, CheckCircle2, Shield, Calendar, Clock } from "lucide-react";
import Dashboard from "./Dashboard";

export default function Landing() {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  // If authenticated, show the Dashboard instead of landing page
  if (isAuthenticated && user) {
    return <Dashboard />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-background font-sans overflow-hidden">
      {/* Navbar */}
      <nav className="border-b border-border/40 bg-background/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-primary/10 p-2 rounded-lg">
              <Calendar className="w-5 h-5 text-primary" />
            </div>
            <span className="text-xl font-bold font-display tracking-tight text-foreground">
              WorkFlow
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Button 
              variant="outline" 
              onClick={() => window.location.href = "/api/login"}
            >
              Sign In
            </Button>
            <Button 
              onClick={() => window.location.href = "/api/login"}
              className="hidden sm:inline-flex"
            >
              Get Started <ArrowRight className="ml-2 w-4 h-4" />
            </Button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <main className="flex-grow">
        <div className="relative pt-16 pb-32 flex content-center items-center justify-center min-h-[calc(100vh-4rem)]">
          <div className="absolute top-0 w-full h-full bg-center bg-cover" 
               style={{
                 backgroundImage: 'radial-gradient(circle at 50% 0%, rgba(59, 130, 246, 0.1) 0%, rgba(0, 0, 0, 0) 50%)'
               }}
          >
            <div className="absolute top-[-10%] right-[-5%] w-96 h-96 bg-purple-500/10 rounded-full blur-3xl" />
            <div className="absolute bottom-[-10%] left-[-5%] w-96 h-96 bg-blue-500/10 rounded-full blur-3xl" />
          </div>
          
          <div className="container relative mx-auto">
            <div className="items-center flex flex-wrap">
              <div className="w-full lg:w-6/12 px-4 ml-auto mr-auto text-center">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary text-secondary-foreground text-xs font-medium mb-6 border border-secondary-foreground/10 animate-fade-in">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                  </span>
                  New Attendance System Live
                </div>
                
                <h1 className="text-5xl md:text-6xl font-display font-bold leading-tight mb-6 animate-enter">
                  Time tracking <br/>
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-violet-600">
                    reimagined.
                  </span>
                </h1>
                
                <p className="mt-4 text-lg text-muted-foreground mb-10 max-w-xl mx-auto animate-enter" style={{ animationDelay: "100ms" }}>
                  Manage leaves, track attendance, and streamline your workforce operations with an elegant, intelligent platform designed for modern teams.
                </p>
                
                <div className="flex flex-col sm:flex-row justify-center gap-4 animate-enter" style={{ animationDelay: "200ms" }}>
                  <Button 
                    className="h-12 px-8 text-lg shadow-xl shadow-primary/20 hover:translate-y-[-2px] transition-transform"
                    onClick={() => window.location.href = "/api/login"}
                  >
                    Employee Login
                  </Button>
                  <Button 
                    variant="outline" 
                    className="h-12 px-8 text-lg"
                    onClick={() => window.location.href = "/api/login"}
                  >
                    Admin Access
                  </Button>
                </div>
              </div>
            </div>

            {/* Feature Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-24 px-4">
              {[
                {
                  icon: <Shield className="w-6 h-6 text-blue-500" />,
                  title: "Secure & Reliable",
                  desc: "Enterprise-grade security ensuring your data remains safe and accessible only to you."
                },
                {
                  icon: <Clock className="w-6 h-6 text-violet-500" />,
                  title: "Smart Tracking",
                  desc: "Automated leave accruals and real-time balance updates for seamless management."
                },
                {
                  icon: <CheckCircle2 className="w-6 h-6 text-green-500" />,
                  title: "Easy Approval",
                  desc: "Streamlined workflow for leave requests and approvals, saving hours of admin time."
                }
              ].map((feature, i) => (
                <div 
                  key={i} 
                  className="p-6 rounded-2xl bg-white/50 border border-white/20 shadow-lg hover:shadow-xl transition-all duration-300 hover:-translate-y-1 backdrop-blur-sm"
                >
                  <div className="w-12 h-12 rounded-xl bg-background shadow-sm flex items-center justify-center mb-4">
                    {feature.icon}
                  </div>
                  <h3 className="text-xl font-semibold mb-2">{feature.title}</h3>
                  <p className="text-muted-foreground">{feature.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
