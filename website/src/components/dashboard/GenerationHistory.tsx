import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import {
  FileText,
  Download,
  Eye,
  Clock,
  ArrowRight,
  FileCheck,
  ChevronDown,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import type { Application } from '@/hooks/useApplications';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { loadApplicationDocuments } from '@/lib/applicationList';
import { groupDocumentsByJob } from '@/lib/documentGroups';
import { toast } from 'sonner';

type GenerationType = 'resume' | 'cover_letter';

interface GenerationHistoryProps {
  applications: Application[];
  /** True until the list has arrived: a placeholder shows, never the empty message. */
  isLoading?: boolean;
  loadFailed?: boolean;
  onRetry?: () => void;
}

function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + '\u2026';
}

function downloadAsTextFile(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function formatTimestamp(dateString: string): string {
  return formatDistanceToNow(new Date(dateString), { addSuffix: true });
}

export function GenerationHistory({ applications, isLoading = false, loadFailed = false, onRetry }: GenerationHistoryProps) {
  const { user } = useAuth();
  const [viewContent, setViewContent] = useState<{
    title: string;
    /** null while the text of this one document is being fetched. */
    content: string | null;
  } | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  // One entry per job, newest first; earlier versions expand underneath.
  const groups = groupDocumentsByJob(applications).slice(0, 10);

  // The list holds no document text: one document is fetched when it is
  // opened or downloaded.
  const textOf = async (app: Application, type: GenerationType): Promise<string> => {
    if (!user) throw new Error('Please sign in again to open this document.');
    const docs = await loadApplicationDocuments(supabase, app.id, user.id);
    return (type === 'resume' ? docs.tailored_resume : docs.tailored_cover_letter) || '';
  };

  const handleDownload = async (app: Application, type: GenerationType) => {
    const company = app.job?.company || 'Unknown';
    const typeLabel = type === 'resume' ? 'Resume' : 'Cover_Letter';
    const filename = `${company}_${typeLabel}.txt`.replace(/\s+/g, '_');
    try {
      downloadAsTextFile(await textOf(app, type), filename);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'This document could not be loaded.');
    }
  };

  const open = (app: Application, type: GenerationType) => {
    const company = app.job?.company || 'Unknown Company';
    const jobTitle = app.job?.title || 'Unknown Position';
    const title = `${type === 'resume' ? 'CV' : 'Cover letter'} - ${company} (${jobTitle})`;
    setViewContent({ title, content: null });
    textOf(app, type)
      .then((content) => setViewContent((now) => (now?.title === title ? { title, content } : now)))
      .catch((error) => {
        setViewContent((now) => (now?.title === title ? { title, content: '' } : now));
        toast.error(error instanceof Error ? error.message : 'This document could not be loaded.');
      });
  };

  const docButtons = (app: Application) => (
    <div className="flex flex-wrap items-center gap-1 shrink-0">
      {(['resume', 'cover_letter'] as const)
        .filter((type) => (type === 'resume' ? app.has_resume : app.has_letter))
        .map((type) => (
          <div key={type} className="flex items-center">
            <DialogTrigger asChild>
              <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => open(app, type)}>
                <Eye className="h-3.5 w-3.5" />
                {type === 'resume' ? 'CV' : 'Letter'}
              </Button>
            </DialogTrigger>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              aria-label={`Download ${type === 'resume' ? 'CV' : 'cover letter'} as text`}
              onClick={() => handleDownload(app, type)}
            >
              <Download className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
    </div>
  );

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
          <FileCheck className="h-4 w-4" />
          Generation History
        </CardTitle>
        {groups.length > 0 && (
          <Link to="/documents">
            <Button variant="ghost" size="sm" className="text-xs gap-1">
              View All
              <ArrowRight className="h-3 w-3" />
            </Button>
          </Link>
        )}
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">
        {isLoading ? (
          <div className="space-y-2" role="status" aria-label="Loading generation history" data-testid="generation-history-loading">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3 rounded-lg border p-3">
                <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-3 w-3/5" />
                </div>
                <Skeleton className="h-7 w-16" />
              </div>
            ))}
          </div>
        ) : loadFailed ? (
          <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <p className="text-sm text-muted-foreground">Your documents could not be loaded.</p>
            {onRetry && (
              <Button variant="outline" size="sm" onClick={onRetry}>
                Try again
              </Button>
            )}
          </div>
        ) : groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <span className="text-3xl mb-2">{'\uD83D\uDC49'}</span>
            <p className="text-sm text-muted-foreground">
              Generate your first resume
            </p>
          </div>
        ) : (
          <Dialog>
            {/* The list takes all the height the card has left and scrolls inside
                it: on wide screens it fills the grid cell beside Profile Strength,
                on small screens it keeps a max height. A soft fade marks more below. */}
            <div className="relative min-h-0 flex-1 lg:min-h-[320px]">
            <div
              data-testid="generation-history-list"
              tabIndex={0}
              role="region"
              aria-label="Generation history list"
              className="max-h-[400px] overflow-y-auto pr-1 pb-10 lg:absolute lg:inset-0 lg:max-h-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
            >
              <div className="space-y-2">
                {groups.map((g, index) => {
                  const app = g.latest;
                  const company = app.job?.company || 'Unknown Company';
                  const jobTitle = app.job?.title || 'Unknown Position';
                  const isOpen = !!expanded[g.key];
                  return (
                    <div key={g.key} className="rounded-lg border p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="h-8 w-8 shrink-0 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium truncate">{truncate(company, 24)}</span>
                              <Badge variant="outline" className="text-[10px] shrink-0">
                                {g.submitted ? 'Applied' : 'Prepared'}
                              </Badge>
                              {index === 0 && (
                                <Badge variant="outline" className="text-[10px] shrink-0 border-primary text-primary">
                                  Latest
                                </Badge>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-xs text-muted-foreground truncate">{jobTitle}</span>
                              <span className="text-xs text-muted-foreground flex items-center gap-1 shrink-0">
                                <Clock className="h-3 w-3" />
                                {formatTimestamp(app.updated_at || app.created_at || new Date().toISOString())}
                              </span>
                            </div>
                          </div>
                        </div>
                        {docButtons(app)}
                      </div>
                      {g.earlier.length > 0 && (
                        <div className="mt-2">
                          <button
                            type="button"
                            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                            aria-expanded={isOpen}
                            onClick={() => setExpanded((prev) => ({ ...prev, [g.key]: !isOpen }))}
                          >
                            {g.earlier.length} earlier {g.earlier.length === 1 ? 'version' : 'versions'}
                            <ChevronDown className={`h-3 w-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                          </button>
                          {isOpen && (
                            <ul className="mt-2 space-y-1.5">
                              {g.earlier.map((v) => (
                                <li key={v.id} className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2 py-1.5">
                                  <span className="text-xs text-muted-foreground">
                                    {formatTimestamp(v.updated_at || v.created_at || new Date().toISOString())}
                                  </span>
                                  {docButtons(v)}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-12 rounded-b-lg bg-gradient-to-t from-card via-card/80 to-transparent" />
            </div>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>{viewContent?.title}</DialogTitle>
              </DialogHeader>
              <ScrollArea className="h-[60vh]">
                {viewContent?.content == null ? (
                  <div className="space-y-3 p-4" role="status" aria-label="Loading document">
                    {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                      <Skeleton key={i} className={`h-4 ${i % 3 === 2 ? 'w-3/5' : 'w-full'}`} />
                    ))}
                  </div>
                ) : (
                  <pre className="whitespace-pre-wrap text-sm p-4 leading-relaxed">
                    {viewContent.content}
                  </pre>
                )}
              </ScrollArea>
            </DialogContent>
          </Dialog>
        )}
      </CardContent>
    </Card>
  );
}
