import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, Button, Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, Input, Label } from "@/components/ui/custom-ui";
import { FileText, Download, AlertCircle, Upload, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

export default function PoliciesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const { data: policiesList, isLoading } = useQuery<any[]>({
    queryKey: ["/api/policies"],
    queryFn: async () => {
      const res = await fetch("/api/policies", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch policies");
      return res.json();
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const res = await fetch("/api/policies", {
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
      queryClient.invalidateQueries({ queryKey: ["/api/policies"] });
      setIsUploadOpen(false);
      toast({ title: "Policy uploaded successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Upload failed", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/policies/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error("Delete failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/policies"] });
      toast({ title: "Policy deleted" });
    },
  });

  const handleUpload = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    uploadMutation.mutate(formData);
  };

  const handleDownload = async (id: number, fileName: string) => {
    const res = await fetch(`/api/policies/${id}/download`, { credentials: "include" });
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
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h2 className="text-2xl font-bold" data-testid="text-policies-title">Policies</h2>
          <p className="text-muted-foreground mt-1">View and download company policies.</p>
        </div>

        {user.isAdmin && (
          <Dialog open={isUploadOpen} onOpenChange={setIsUploadOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2" data-testid="button-upload-policy">
                <Upload className="w-4 h-4" />
                Upload Policy
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Upload Policy Document</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleUpload} className="space-y-4 mt-4">
                <div className="space-y-2">
                  <Label>Policy Title</Label>
                  <Input name="title" required placeholder="Leave Policy 2026" data-testid="input-policy-title" />
                </div>
                <div className="space-y-2">
                  <Label>File (PDF, DOC, etc.)</Label>
                  <Input name="file" type="file" required data-testid="input-policy-file" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" />
                </div>
                <div className="flex justify-end gap-2 pt-4">
                  <Button type="button" variant="ghost" onClick={() => setIsUploadOpen(false)}>Cancel</Button>
                  <Button type="submit" disabled={uploadMutation.isPending} data-testid="button-submit-policy">
                    {uploadMutation.isPending ? "Uploading..." : "Upload"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground">Loading policies...</div>
        ) : !policiesList || policiesList.length === 0 ? (
          <div className="p-12 flex flex-col items-center justify-center text-center">
            <div className="bg-muted p-4 rounded-full mb-4">
              <AlertCircle className="w-8 h-8 text-muted-foreground" />
            </div>
            <h4 className="text-lg font-semibold mb-2">No policies found</h4>
            <p className="text-muted-foreground">
              {user.isAdmin
                ? "Upload company policies for employees to view."
                : "Company policies will appear here once uploaded by the admin."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="table-policies">
              <thead className="bg-muted/50 border-b">
                <tr>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Title</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">File</th>
                  <th className="px-6 py-4 text-left font-medium text-muted-foreground">Uploaded</th>
                  <th className="px-6 py-4 text-right font-medium text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {policiesList.map((p: any) => (
                  <tr key={p.id} className="hover:bg-muted/30 transition-colors" data-testid={`row-policy-${p.id}`}>
                    <td className="px-6 py-4 font-medium flex items-center gap-2">
                      <FileText className="w-4 h-4 text-green-500" />
                      {p.title}
                    </td>
                    <td className="px-6 py-4 text-muted-foreground text-xs">
                      {p.fileName}
                    </td>
                    <td className="px-6 py-4 text-muted-foreground">
                      {p.uploadedAt ? format(new Date(p.uploadedAt), 'PP') : '-'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="outline"
                          className="gap-2"
                          onClick={() => handleDownload(p.id, p.fileName)}
                          data-testid={`button-download-policy-${p.id}`}
                        >
                          <Download className="w-4 h-4" />
                          Download
                        </Button>
                        {user.isAdmin && (
                          <Button
                            variant="destructive"
                            className="h-9 w-9 p-0"
                            onClick={() => deleteMutation.mutate(p.id)}
                            data-testid={`button-delete-policy-${p.id}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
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
