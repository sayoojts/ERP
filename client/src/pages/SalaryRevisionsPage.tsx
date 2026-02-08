import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";
import { Card, Button } from "@/components/ui/custom-ui";
import { TrendingUp, Download, AlertCircle } from "lucide-react";
import { format } from "date-fns";

export default function SalaryRevisionsPage() {
  const { user } = useAuth();

  const { data: revisions, isLoading } = useQuery<any[]>({
    queryKey: ["/api/salary-revisions"],
    queryFn: async () => {
      const res = await fetch("/api/salary-revisions", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch salary revisions");
      return res.json();
    },
  });

  const handleDownload = async (id: number, fileName: string) => {
    const res = await fetch(`/api/salary-revisions/${id}/download`, { credentials: "include" });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold" data-testid="text-salary-revisions-title">Salary Revisions</h2>
        <p className="text-muted-foreground mt-1">View and download your salary revision documents.</p>
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading salary revisions...</div>
        ) : !revisions || revisions.length === 0 ? (
          <div className="p-12 flex flex-col items-center justify-center text-center">
            <div className="bg-muted p-4 rounded-full mb-4">
              <AlertCircle className="w-8 h-8 text-muted-foreground" />
            </div>
            <h4 className="text-lg font-semibold mb-2">No salary revisions found</h4>
            <p className="text-muted-foreground">Your salary revision documents will appear here once uploaded by the admin.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="table-salary-revisions">
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Title</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Effective Date</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">File</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Uploaded</th>
                  <th className="px-6 py-4 text-right font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {revisions.map((r: any) => (
                  <tr key={r.id} className="hover:bg-muted/30 transition-colors" data-testid={`row-revision-${r.id}`}>
                    <td className="px-6 py-4 font-medium flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-green-500" />
                      {r.title}
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {format(new Date(r.effectiveDate), 'PPP')}
                    </td>
                    <td className="px-6 py-4 text-muted-foreground text-xs">
                      {r.fileName}
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {r.uploadedAt ? format(new Date(r.uploadedAt), 'PP') : '-'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Button
                        variant="outline"
                        className="gap-2"
                        onClick={() => handleDownload(r.id, r.fileName)}
                        data-testid={`button-download-revision-${r.id}`}
                      >
                        <Download className="w-4 h-4" />
                        Download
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
