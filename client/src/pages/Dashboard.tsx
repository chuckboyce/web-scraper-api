import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { Loader2, Trash2, RotateCw, Eye } from "lucide-react";
import { getLoginUrl } from "@/const";

export default function Dashboard() {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const [location, setLocation] = useLocation();
  const [url, setUrl] = useState("");
  const [googleDriveFolderId, setGoogleDriveFolderId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteJobId, setDeleteJobId] = useState<number | null>(null);

  // Only fetch jobs if user is authenticated
  const { data: jobs, isLoading, refetch } = trpc.scraper.listJobs.useQuery(undefined, {
    enabled: isAuthenticated,
  });
  const submitScrapeMutation = trpc.scraper.submitScrape.useMutation();
  const deleteJobMutation = trpc.scraper.deleteJob.useMutation();

  // Redirect to login if not authenticated
  if (!authLoading && !isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50 p-6 flex items-center justify-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Authentication Required</CardTitle>
            <CardDescription>You need to log in to access the dashboard</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              onClick={() => (window.location.href = getLoginUrl())}
              className="w-full"
            >
              Sign In
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-gray-50 p-6 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  const handleSubmitScrape = async () => {
    if (!url.trim()) {
      toast.error("Please enter a URL");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await submitScrapeMutation.mutateAsync({
        url: url.trim(),
        googleDriveFolderId: googleDriveFolderId.trim() || undefined,
      });

      toast.success(result.message);
      setUrl("");
      setGoogleDriveFolderId("");
      refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to submit scraping job");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteJob = async (jobId: number) => {
    try {
      await deleteJobMutation.mutateAsync({ jobId });
      toast.success("Scraping job deleted successfully");
      setDeleteJobId(null);
      refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete job");
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending":
        return "bg-yellow-100 text-yellow-800";
      case "scraping":
        return "bg-blue-100 text-blue-800";
      case "completed":
        return "bg-green-100 text-green-800";
      case "failed":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Web Scraper Dashboard</h1>
          <p className="text-gray-600 mt-2">Manage and track your web scraping jobs</p>
          {user && <p className="text-sm text-gray-500 mt-1">Logged in as {user.email}</p>}
        </div>

        {/* Submit Scrape Form */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Submit New Scraping Job</CardTitle>
            <CardDescription>Enter a URL to scrape and optionally save results to Google Drive</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Website URL</label>
                <Input
                  type="url"
                  placeholder="https://example.com"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Google Drive Folder ID (Optional)
                </label>
                <Input
                  type="text"
                  placeholder="Folder ID from Google Drive URL"
                  value={googleDriveFolderId}
                  onChange={(e) => setGoogleDriveFolderId(e.target.value)}
                  disabled={isSubmitting}
                />
                <p className="text-xs text-gray-500 mt-1">
                  Leave empty to skip Google Drive upload. If provided, scraped content will be saved to this folder.
                </p>
              </div>

              <Button
                onClick={handleSubmitScrape}
                disabled={isSubmitting}
                className="w-full"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  "Submit Scraping Job"
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Scraping Jobs List */}
        <Card>
          <CardHeader>
            <CardTitle>Scraping Jobs</CardTitle>
            <CardDescription>
              {jobs?.length === 0 ? "No scraping jobs yet" : `${jobs?.length} job${jobs?.length !== 1 ? "s" : ""}`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
              </div>
            ) : jobs && jobs.length > 0 ? (
              <div className="space-y-4">
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="font-medium text-gray-900 truncate">{job.url}</h3>
                        <Badge className={getStatusColor(job.status)}>
                          {job.status}
                        </Badge>
                      </div>
                      <p className="text-sm text-gray-500">
                        Created {new Date(job.createdAt).toLocaleDateString()} at{" "}
                        {new Date(job.createdAt).toLocaleTimeString()}
                      </p>
                      {job.errorMessage && (
                        <p className="text-sm text-red-600 mt-1">Error: {job.errorMessage}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 ml-4">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setLocation(`/job/${job.id}`)}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        View
                      </Button>

                      <Dialog>
                        <DialogTrigger asChild>
                          <Button variant="outline" size="sm">
                            <RotateCw className="h-4 w-4 mr-1" />
                            Rescrape
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Rescrape Website</DialogTitle>
                            <DialogDescription>
                              This will rescrape the website and update all extracted data.
                            </DialogDescription>
                          </DialogHeader>
                          <div className="space-y-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">
                                Google Drive Folder ID (Optional)
                              </label>
                              <Input
                                type="text"
                                placeholder="Folder ID from Google Drive URL"
                                defaultValue={googleDriveFolderId}
                                onChange={(e) => setGoogleDriveFolderId(e.target.value)}
                              />
                            </div>
                            <Button
                              onClick={() => {
                                // Handle rescrape
                              }}
                              className="w-full"
                            >
                              Rescrape
                            </Button>
                          </div>
                        </DialogContent>
                      </Dialog>

                      <AlertDialog open={deleteJobId === job.id} onOpenChange={(open) => !open && setDeleteJobId(null)}>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => setDeleteJobId(job.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Delete Scraping Job</AlertDialogTitle>
                            <AlertDialogDescription>
                              Are you sure you want to delete this scraping job? This action cannot be undone.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <div className="flex gap-3">
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleDeleteJob(job.id)}
                              className="bg-red-600 hover:bg-red-700"
                            >
                              Delete
                            </AlertDialogAction>
                          </div>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-gray-500">No scraping jobs yet. Submit one to get started!</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
