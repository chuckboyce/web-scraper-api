import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { trpc } from "@/lib/trpc";
import { useLocation } from "wouter";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2, ArrowLeft, RotateCw, Mail, Phone, MapPin, Share2 } from "lucide-react";
import { Streamdown } from "streamdown";

interface JobDetailsProps {
  params: {
    id: string;
  };
}

export default function JobDetails({ params }: JobDetailsProps) {
  const jobId = parseInt(params.id, 10);
  const [, setLocation] = useLocation();
  const [activeTab, setActiveTab] = useState("content");

  const { data: result, isLoading, refetch } = trpc.scraper.getResults.useQuery({ jobId });
  const rescrapeM = trpc.scraper.rescrape.useMutation();

  const handleRescrape = async () => {
    try {
      await rescrapeM.mutateAsync({ jobId });
      toast.success("Rescraping started");
      refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to rescrape");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (!result) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-4xl mx-auto">
          <Button variant="outline" onClick={() => setLocation("/")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Dashboard
          </Button>
          <div className="mt-8 text-center">
            <p className="text-gray-500">Job not found</p>
          </div>
        </div>
      </div>
    );
  }

  const { job, content, images, contactInfo, headerFooters, socialMedia } = result;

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

  const metadata = content?.metadata ? JSON.parse(content.metadata) : null;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <Button variant="outline" onClick={() => setLocation("/")} className="mb-4">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Dashboard
          </Button>

          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 break-all">{job.url}</h1>
              <div className="flex items-center gap-3 mt-2">
                <Badge className={getStatusColor(job.status)}>
                  {job.status}
                </Badge>
                <p className="text-sm text-gray-600">
                  Created {new Date(job.createdAt).toLocaleDateString()}
                </p>
              </div>
            </div>

            <Button
              onClick={handleRescrape}
              disabled={rescrapeM.isPending}
              variant="outline"
            >
              {rescrapeM.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Rescraping...
                </>
              ) : (
                <>
                  <RotateCw className="h-4 w-4 mr-2" />
                  Rescrape
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Contact Information Card */}
        {contactInfo && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Share2 className="h-5 w-5" />
                Contact Information
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {contactInfo.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-gray-400" />
                    <a href={`mailto:${contactInfo.email}`} className="text-blue-600 hover:underline">
                      {contactInfo.email}
                    </a>
                  </div>
                )}
                {contactInfo.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-gray-400" />
                    <a href={`tel:${contactInfo.phone}`} className="text-blue-600 hover:underline">
                      {contactInfo.phone}
                    </a>
                  </div>
                )}
                {contactInfo.address && (
                  <div className="flex items-start gap-2 md:col-span-2">
                    <MapPin className="h-4 w-4 text-gray-400 mt-1 flex-shrink-0" />
                    <p className="text-gray-700">{contactInfo.address}</p>
                  </div>
                )}
                {contactInfo.contactName && (
                  <div className="md:col-span-2">
                    <p className="text-sm text-gray-600">Contact: {contactInfo.contactName}</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Social Media Links */}
        {socialMedia && socialMedia.length > 0 && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Social Media Links</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-3">
                {socialMedia.map((link, idx) => (
                  <a
                    key={idx}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
                  >
                    <span className="text-sm font-medium capitalize">{link.platform}</span>
                  </a>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Tabs for Content */}
        <Card>
          <CardHeader>
            <CardTitle>Scraped Content</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="grid w-full grid-cols-5">
                <TabsTrigger value="content">Content</TabsTrigger>
                <TabsTrigger value="images">Images ({images?.length || 0})</TabsTrigger>
                <TabsTrigger value="metadata">Metadata</TabsTrigger>
                <TabsTrigger value="headers">Headers</TabsTrigger>
                <TabsTrigger value="footers">Footers</TabsTrigger>
              </TabsList>

              {/* Content Tab */}
              <TabsContent value="content" className="mt-6">
                {content?.textContent ? (
                  <div className="prose prose-sm max-w-none bg-white p-4 rounded border border-gray-200">
                    <Streamdown>{content.textContent}</Streamdown>
                  </div>
                ) : (
                  <p className="text-gray-500 text-center py-8">No content extracted yet</p>
                )}
              </TabsContent>

              {/* Images Tab */}
              <TabsContent value="images" className="mt-6">
                {images && images.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {images.map((img, idx) => (
                      <div key={idx} className="border border-gray-200 rounded-lg overflow-hidden">
                        <img
                          src={img.localPath}
                          alt={img.altText || `Image ${idx + 1}`}
                          className="w-full h-48 object-cover"
                        />
                        {img.altText && (
                          <p className="p-2 text-sm text-gray-600 bg-gray-50">{img.altText}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-center py-8">No images found</p>
                )}
              </TabsContent>

              {/* Metadata Tab */}
              <TabsContent value="metadata" className="mt-6">
                {metadata ? (
                  <div className="bg-white p-4 rounded border border-gray-200">
                    <pre className="text-sm overflow-auto">
                      {JSON.stringify(metadata, null, 2)}
                    </pre>
                  </div>
                ) : (
                  <p className="text-gray-500 text-center py-8">No metadata available</p>
                )}
              </TabsContent>

              {/* Headers Tab */}
              <TabsContent value="headers" className="mt-6">
                {headerFooters && headerFooters.filter((hf) => hf.type === "header").length > 0 ? (
                  <div className="space-y-4">
                    {headerFooters
                      .filter((hf) => hf.type === "header")
                      .map((header, idx) => (
                        <div key={idx} className="bg-white p-4 rounded border border-gray-200">
                          <h3 className="font-medium mb-2">Header {idx + 1}</h3>
                          <div className="bg-gray-50 p-3 rounded text-sm overflow-auto max-h-64">
                            <pre>{header.content}</pre>
                          </div>
                        </div>
                      ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-center py-8">No headers found</p>
                )}
              </TabsContent>

              {/* Footers Tab */}
              <TabsContent value="footers" className="mt-6">
                {headerFooters && headerFooters.filter((hf) => hf.type === "footer").length > 0 ? (
                  <div className="space-y-4">
                    {headerFooters
                      .filter((hf) => hf.type === "footer")
                      .map((footer, idx) => (
                        <div key={idx} className="bg-white p-4 rounded border border-gray-200">
                          <h3 className="font-medium mb-2">Footer {idx + 1}</h3>
                          <div className="bg-gray-50 p-3 rounded text-sm overflow-auto max-h-64">
                            <pre>{footer.content}</pre>
                          </div>
                        </div>
                      ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-center py-8">No footers found</p>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
