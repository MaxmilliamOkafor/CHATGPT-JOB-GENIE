import { useState, useEffect, useCallback } from 'react';
import { needsYouUpdate } from '../../supabase/functions/_shared/december14';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { toast } from 'sonner';
import { displayJob, tidyJobForSave } from '@/lib/jobRecords';
import { loadCompanyAliases } from './companyAliases';

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  salary: string | null;
  description: string | null;
  requirements: string[];
  platform: string | null;
  url: string | null;
  posted_date: string;
  created_at?: string;
  match_score: number;
  status: 'pending' | 'applied' | 'interviewing' | 'offered' | 'rejected' | 'needs_you';
  applied_at: string | null;
  /** Why the job was held back, and when; set only while status is 'needs_you'. */
  needs_you_reason?: string | null;
  needs_you_at?: string | null;
  url_status?: string;
  report_count?: number;
}

const JOBS_PER_PAGE = 20;

export function useJobs() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);

  const fetchJobs = useCallback(async (pageNum: number, append = false) => {
    if (!user) return;

    try {
      const from = pageNum * JOBS_PER_PAGE;
      const to = from + JOBS_PER_PAGE - 1;

      const aliasesPromise = loadCompanyAliases(user.id);
      const { data, error, count } = await supabase
        .from('jobs')
        .select('*', { count: 'exact' })
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) throw error;
      const aliases = await aliasesPromise;

      const typedData = (data || []).map(job => ({
        ...displayJob(job, aliases),
        requirements: job.requirements || [],
        status: job.status as Job['status']
      }));

      if (append) {
        setJobs(prev => [...prev, ...typedData]);
      } else {
        setJobs(typedData);
      }

      setHasMore((count || 0) > from + typedData.length);
    } catch (error) {
      console.error('Error fetching jobs:', error);
      toast.error('Failed to load jobs');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  // Initial fetch and real-time subscription
  useEffect(() => {
    if (!user) return;

    setPage(0);
    setJobs([]);
    setHasMore(true);
    setIsLoading(true);
    fetchJobs(0);

    // Subscribe to real-time updates for this user's jobs
    const channel = supabase
      .channel('jobs-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'jobs',
          filter: `user_id=eq.${user.id}`
        },
        (payload) => {
          console.log('New job received:', payload.new);
          const newJob = {
            ...displayJob(payload.new as Job),
            requirements: payload.new.requirements || [],
            status: payload.new.status as Job['status']
          } as Job;
          
          // Add to beginning of list (most recent first)
          setJobs(prev => {
            // Avoid duplicates
            if (prev.some(j => j.id === newJob.id)) return prev;
            return [newJob, ...prev];
          });
          
          toast.success(`New job added: ${newJob.title} at ${newJob.company}`);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'jobs',
          filter: `user_id=eq.${user.id}`
        },
        (payload) => {
          const updatedJob = {
            ...displayJob(payload.new as Job),
            requirements: payload.new.requirements || [],
            status: payload.new.status as Job['status']
          } as Job;
          
          setJobs(prev => prev.map(j => 
            j.id === updatedJob.id ? updatedJob : j
          ));
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'jobs',
          filter: `user_id=eq.${user.id}`
        },
        (payload) => {
          setJobs(prev => prev.filter(j => j.id !== payload.old.id));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, fetchJobs]);

  const loadMore = useCallback(() => {
    if (!isLoading && hasMore) {
      const nextPage = page + 1;
      setPage(nextPage);
      fetchJobs(nextPage, true);
    }
  }, [isLoading, hasMore, page, fetchJobs]);

  const addJob = async (job: Omit<Job, 'id'>) => {
    if (!user) return null;

    try {
      const { data, error } = await supabase
        .from('jobs')
        .insert({ ...tidyJobForSave(job), user_id: user.id })
        .select()
        .single();

      if (error) throw error;

      const typedJob = {
        ...data,
        requirements: data.requirements || [],
        status: data.status as Job['status']
      };

      setJobs(prev => [typedJob, ...prev]);
      return typedJob;
    } catch (error) {
      console.error('Error adding job:', error);
      toast.error('Failed to add job');
      return null;
    }
  };

  const updateJobStatus = async (jobId: string, status: Job['status']) => {
    try {
      const updates: any = { status };
      if (status === 'applied') {
        updates.applied_at = new Date().toISOString();
      }
      // Leaving "needs you" clears its reason; Retry puts the job back to pending.
      if (status !== 'needs_you') {
        updates.needs_you_reason = null;
        updates.needs_you_at = null;
      }

      const { error } = await supabase
        .from('jobs')
        .update(updates)
        .eq('id', jobId);

      if (error) throw error;

      setJobs(prev => prev.map(j => 
        j.id === jobId ? { ...j, ...updates } : j
      ));
    } catch (error) {
      console.error('Error updating job:', error);
      toast.error('Failed to update job');
    }
  };

  /** A job held back is saved as "needs you" with its reason and time; it is never marked applied. */
  const markNeedsYou = async (jobId: string, reason: string) => {
    const updates = needsYouUpdate(reason);
    const { error } = await supabase.from('jobs').update(updates).eq('id', jobId);
    if (error) {
      console.error('Error saving needs you:', error);
      toast.error('Could not save why this job was held back');
      return;
    }
    setJobs(prev => prev.map(j => (j.id === jobId ? { ...j, ...updates } : j)));
  };

  const addBulkJobs = async (jobsToAdd: Omit<Job, 'id'>[]) => {
    if (!user) return [];

    try {
      const jobsWithUser = jobsToAdd.map(job => ({ ...tidyJobForSave(job), user_id: user.id }));
      
      const { data, error } = await supabase
        .from('jobs')
        .insert(jobsWithUser)
        .select();

      if (error) throw error;

      const typedJobs = (data || []).map(job => ({
        ...job,
        requirements: job.requirements || [],
        status: job.status as Job['status']
      }));

      setJobs(prev => [...typedJobs, ...prev]);
      return typedJobs;
    } catch (error) {
      console.error('Error adding bulk jobs:', error);
      toast.error('Failed to add jobs');
      return [];
    }
  };

  return {
    jobs,
    isLoading,
    hasMore,
    loadMore,
    addJob,
    updateJobStatus,
    markNeedsYou,
    addBulkJobs,
    refetch: () => fetchJobs(0),
  };
}
