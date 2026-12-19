import { useEffect, useMemo, useState } from 'react';
import { AppLayout, ViewHeader } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApplications, type Application } from '@/hooks/useApplications';
import { useProfile } from '@/hooks/useProfile';

import { ChevronDown, Copy, Download, Eye, FileText, Loader2, Search, RefreshCw } from 'lucide-react';
import { groupDocumentsByJob } from '@/lib/documentGroups';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { refreshDocuments } from '@/lib/refreshDocuments';
import { loadApplicationDocuments, rememberApplicationDocuments, type ApplicationDocuments } from '@/lib/applicationList';
import { Skeleton } from '@/components/ui/skeleton';
import { WhatChangedBox } from '@/components/documents/WhatChangedBox';
import { toast } from 'sonner';
import {
  documentSlug as slug,
  documentVersion,
  downloadBase64Document,
  downloadText,
  generateDocument,
  type DocKind,
} from '@/lib/documentExport';

export default function Documents() {
  const { applications, isLoading, fetchApplications } = useApplications();
  const { user } = useAuth();
  const { profile } = useProfile();

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Application | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [changes, setChanges] = useState<string[]>([]);
  /** Text of the open application only; null while it is being fetched. */
  const [docs, setDocs] = useState<ApplicationDocuments | null>(null);

  // The list holds no document text: it is fetched when one entry is opened.
  useEffect(() => {
    setDocs(null);
    if (!open?.id || !user) return;
    let live = true;
    loadApplicationDocuments(supabase, open.id, user.id)
      .then((loaded) => live && setDocs(loaded))
      .catch((error) => {
        if (!live) return;
        setDocs({ tailored_resume: null, tailored_cover_letter: null });
        toast.error(error instanceof Error ? error.message : 'This document could not be loaded.');
      });
    return () => {
      live = false;
    };
  }, [open?.id, user]);

  const refresh = async () => {
    if (!open || !user || refreshing) return;
    setRefreshing(true);
    try {
      const { whatChanged, ...updated } = await refreshDocuments(supabase, open.id, user.id);
      const fresh: ApplicationDocuments = {
        tailored_resume: updated.tailored_resume ?? null,
        tailored_cover_letter: updated.tailored_cover_letter ?? null,
        job_description: docs?.job_description ?? null,
      };
      rememberApplicationDocuments(open.id, user.id, fresh);
      setDocs(fresh);
      setOpen({ ...open, updated_at: updated.updated_at ?? open.updated_at, has_resume: true, has_letter: true });
      setChanges(whatChanged);
      setExported({});
      await fetchApplications();
      toast.success('CV and cover letter updated from your latest saved profile');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Your documents could not be refreshed.');
    } finally {
      setRefreshing(false);
    }
  };
  /** Fingerprint of the text behind each downloaded file, so stale saves are flagged. */
  const [exported, setExported] = useState<Record<string, string>>({});

  // A different application means different documents: clear the export state
  // so one document's freshness never speaks for another's.
  useEffect(() => {
    setExported({});
    setExporting(null);
    setChanges([]);
  }, [open?.id]);

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  // One entry per job: the newest version leads, earlier versions stay reachable.
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groupDocumentsByJob(applications).filter((g) =>
      !q
        ? true
        : `${g.latest.job?.title ?? ''} ${g.latest.job?.company ?? ''}`.toLowerCase().includes(q)
    );
  }, [applications, query]);

  return (
    <AppLayout>
      <div className="space-y-6">
        <ViewHeader
          title="Documents"
          hint="CV and cover letter generated for each application. Review the text before you send it."
        />

        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by role or company"
            className="pl-9"
            aria-label="Search documents"
          />
        </div>

        {isLoading ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading documents
          </div>
        ) : groups.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-start gap-3 py-10">
              <FileText className="h-6 w-6 text-muted-foreground" />
              <p className="font-medium">No documents yet</p>
              <p className="text-sm text-muted-foreground">
                Tailor a CV from a job in Apply and it will appear here.
              </p>
              <Button asChild>
                <a href="/apply?tab=jobs">Go to saved jobs</a>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {groups.map((g) => {
              const a = g.latest;
              const isOpen = !!expanded[g.key];
              return (
                <Card key={g.key} className="flex flex-col">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base leading-snug">
                      {a.job?.title ?? 'Untitled role'}
                    </CardTitle>
                    <p className="text-sm text-muted-foreground">{a.job?.company ?? 'Unknown company'}</p>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {a.has_resume && <Badge variant="secondary">CV</Badge>}
                      {a.has_letter && <Badge variant="secondary">Cover letter</Badge>}
                      <Badge variant="outline">{g.submitted ? 'Applied' : 'Prepared'}</Badge>
                      {a.updated_at && (
                        <Badge variant="outline">
                          {new Date(a.updated_at).toLocaleDateString('en-GB')}
                        </Badge>
                      )}
                    </div>
                    <Button className="w-full" onClick={() => setOpen(a)}>
                      <Eye className="mr-2 h-4 w-4" /> Review
                    </Button>
                    {g.earlier.length > 0 && (
                      <div className="space-y-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full justify-between"
                          aria-expanded={isOpen}
                          onClick={() => setExpanded((prev) => ({ ...prev, [g.key]: !isOpen }))}
                        >
                          {g.earlier.length} earlier {g.earlier.length === 1 ? 'version' : 'versions'}
                          <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                        </Button>
                        {isOpen && (
                          <ul className="space-y-1.5">
                            {g.earlier.map((v) => (
                              <li key={v.id} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                                <span className="text-muted-foreground">
                                  {v.updated_at ? new Date(v.updated_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Date not recorded'}
                                  {' - '}
                                  {[v.has_resume && 'CV', v.has_letter && 'cover letter'].filter(Boolean).join(' and ')}
                                </span>
                                <Button variant="outline" size="sm" onClick={() => setOpen(v)}>
                                  Open
                                </Button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={!!open} onOpenChange={(v) => !v && !refreshing && setOpen(null)}>
        <DialogContent className="max-h-[85vh] max-w-4xl overflow-hidden">
          <DialogHeader>
            <DialogTitle>
              {open?.job?.title} — {open?.job?.company}
            </DialogTitle>
          </DialogHeader>
          <Button variant="secondary" disabled={refreshing || !!exporting || !user || docs === null} onClick={refresh}>
            {refreshing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            {refreshing ? 'Updating documents...' : 'Update from latest profile'}
          </Button>
          <WhatChangedBox lines={changes} />
          <Tabs defaultValue="cv">
            <TabsList>
              <TabsTrigger value="cv">CV</TabsTrigger>
              <TabsTrigger value="letter">Cover letter</TabsTrigger>
            </TabsList>
            {(['cv', 'letter'] as const).map((kind) => {
              const text =
                (kind === 'cv' ? docs?.tailored_resume : docs?.tailored_cover_letter) ?? '';
              const base = [profile?.first_name, profile?.last_name, open?.job?.title, kind === 'cv' ? 'CV' : 'Cover_Letter'].filter(Boolean).map((part) => slug(part ?? '').replace(/-/g, '_')).join('_');
              const docKind: DocKind = kind === 'cv' ? 'cv' : 'coverletter';
              const version = documentVersion(
                text,
                open?.job?.title ?? '',
                open?.job?.company ?? '',
              );
              const busy = exporting === `${open?.id}:${kind}`;
              return (
                <TabsContent key={kind} value={kind} className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      disabled={!text || refreshing}
                      onClick={() => {
                        navigator.clipboard.writeText(text);
                        toast.success('Copied');
                      }}
                    >
                      <Copy className="mr-2 h-4 w-4" /> Copy
                    </Button>
                    {(['pdf'] as const).map((format) => <Button
                      key={format}
                      variant={format === 'pdf' ? 'default' : 'outline'}
                      disabled={!text || !!exporting || refreshing}
                      onClick={async () => {
                        setExporting(`${open?.id}:${kind}`);
                        try {
                          const out = await generateDocument({
                            text,
                            kind: docKind,
                            jobTitle: open?.job?.title,
                            company: open?.job?.company,
                            fileName: `${base}.${format}`,
                            format,
                            firstName: profile?.first_name ?? '',
                            lastName: profile?.last_name ?? '',
                            jobDescription: docs?.job_description ?? '',
                          });

                          downloadBase64Document(out.base64, out.fileName, format);
                          setExported((prev) => ({ ...prev, [`${open?.id}:${kind}`]: out.version }));
                          toast.success(`${format === 'pdf' ? 'PDF' : 'Word'} file downloaded`);
                        } catch (e) {
                          setExported((prev) => {
                            const next = { ...prev };
                            delete next[`${open?.id}:${kind}`];
                            return next;
                          });
                          toast.error(
                            e instanceof Error
                              ? e.message
                              : 'The file could not be created. Nothing was downloaded.',
                          );
                        } finally {
                          setExporting(null);
                        }
                      }}
                    >
                      {busy ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="mr-2 h-4 w-4" />
                      )}
                      {format === 'pdf' ? 'Download PDF' : 'Download Word version'}
                    </Button>)}
                    <Button
                      variant="outline"
                      disabled={!text || refreshing}
                      onClick={() => downloadText(`${base}.txt`, text)}
                    >
                      Download text
                    </Button>
                  </div>
                  {exported[`${open?.id}:${kind}`] &&
                    exported[`${open?.id}:${kind}`] !== version && (
                      <p className="text-sm text-amber-300">
                        This text changed after your last download. The file you saved is out of
                        date - download it again.
                      </p>
                    )}
                  {docs === null ? (
                    <div className="space-y-3 rounded-lg border border-border bg-background p-4" role="status" aria-label="Loading document">
                      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                        <Skeleton key={i} className={`h-4 ${i % 3 === 2 ? 'w-3/5' : 'w-full'}`} />
                      ))}
                    </div>
                  ) : (
                    <pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-background p-4 text-sm">
                      {text || 'Not generated yet.'}
                    </pre>
                  )}
                </TabsContent>
              );
            })}
          </Tabs>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
