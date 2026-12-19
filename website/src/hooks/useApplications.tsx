import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { toast } from 'sonner';
import { displayJob } from '@/lib/jobRecords';
import { loadCompanyAliases } from './companyAliases';
import { APPLICATION_LIST_SELECT, readAllPages, withDocumentFlags } from '@/lib/applicationList';

export interface Application {
  id: string;
  job_id: string;
  user_id: string;
  status: 'pending' | 'applied' | 'interviewing' | 'offered' | 'rejected' | null;
  applied_at: string | null;
  /** Whether a CV / cover letter is saved. The text itself is loaded on demand
   *  with loadApplicationDocuments, never with the list. */
  has_resume: boolean;
  has_letter: boolean;
  email_sent: boolean | null;
  email_sent_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  match_score?: number | null;
  job?: {
    id: string;
    title: string;
    company: string;
    location: string;
    url: string | null;
    salary: string | null;
    match_score?: number | null;
  };
}

export function useApplications() {
  const { user } = useAuth();
  const [applications, setApplications] = useState<Application[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const fetchApplications = useCallback(async () => {
    if (!user) return;

    try {
      setIsLoading(true);
      const aliasesPromise = loadCompanyAliases(user.id);
      // Lists and counts load small columns only. Which rows hold a CV or a
      // letter comes from two id-only reads, so no document text is downloaded.
      const withText = (column: 'tailored_resume' | 'tailored_cover_letter') =>
        readAllPages<{ id: string }>((from, to) =>
          supabase
            .from('applications')
            .select('id')
            .eq('user_id', user.id)
            .not(column, 'is', null)
            .neq(column, '')
            .order('id')
            .range(from, to),
        );
      const [data, cvRows, letterRows] = await Promise.all([
        readAllPages<any>((from, to) =>
          supabase
            .from('applications')
            .select(APPLICATION_LIST_SELECT)
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .order('id')
            .range(from, to),
        ),
        withText('tailored_resume'),
        withText('tailored_cover_letter'),
      ]);

      // Old rows can hold page-title wrappers, web-address company names or
      // "Dublin, US"; they are shown tidy without rewriting what is stored.
      const aliases = await aliasesPromise;
      setApplications(
        withDocumentFlags(data, cvRows.map((r) => r.id), letterRows.map((r) => r.id)).map((app: any) =>
          app.job ? { ...app, job: displayJob(app.job, aliases) } : app,
        ),
      );
      setLoadFailed(false);
    } catch (error) {
      console.error('Error fetching applications:', error);
      setLoadFailed(true);
      toast.error('Failed to load applications');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchApplications();
    }
  }, [user, fetchApplications]);

  const deleteApplications = async (ids: string[]) => {
    try {
      const { error } = await supabase
        .from('applications')
        .delete()
        .in('id', ids);

      if (error) throw error;

      setApplications((prev) => prev.filter((app) => !ids.includes(app.id)));
      toast.success(`Deleted ${ids.length} application(s)`);
    } catch (error) {
      console.error('Error deleting applications:', error);
      toast.error('Failed to delete applications');
    }
  };

  const updateApplicationStatus = async (
    id: string,
    status: Application['status']
  ) => {
    try {
      const { error } = await supabase
        .from('applications')
        .update({ status })
        .eq('id', id);

      if (error) throw error;

      setApplications((prev) =>
        prev.map((app) => (app.id === id ? { ...app, status } : app))
      );
      toast.success('Application status updated');
    } catch (error) {
      console.error('Error updating application:', error);
      toast.error('Failed to update application');
    }
  };

  return {
    applications,
    isLoading,
    loadFailed,
    fetchApplications,
    deleteApplications,
    updateApplicationStatus,
  };
}
