import { useState, useEffect, useMemo } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { StatsCard } from '@/components/dashboard/StatsCard';
import { AIProviderStatus } from '@/components/dashboard/AIProviderStatus';
import { AIProviderHealth } from '@/components/dashboard/AIProviderHealth';
import { ResumeStrengthAnalyzer } from '@/components/dashboard/ResumeStrengthAnalyzer';
import { GenerationHistory } from '@/components/dashboard/GenerationHistory';
import { InterviewPrepTips } from '@/components/dashboard/InterviewPrepTips';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/hooks/useAuth';
import { useJobs } from '@/hooks/useJobs';
import { useProfile } from '@/hooks/useProfile';
import { useApplications } from '@/hooks/useApplications';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useJobPreferences } from '@/hooks/useJobPreferences';
import { loadCompanyAliases } from '@/hooks/companyAliases';
import { displayJob, hasRealTitle } from '@/lib/jobRecords';
import { countSubmitted } from '@/lib/documentGroups';
import { matchLabel, rankTopMatches } from '@/lib/profileMatch';
import {
  Briefcase,
  CheckCircle2,
  MessageCircle,
  Gift,
  Zap,
  ArrowRight,
  Sparkles,
  Target,
  User,
  LogOut,
  Infinity,
  TrendingUp,
} from 'lucide-react';

const Dashboard = () => {
  const { user, signOut } = useAuth();
  const { jobs, isLoading: jobsLoading } = useJobs();
  const { profile } = useProfile();
  const { applications, isLoading: applicationsLoading, loadFailed, fetchApplications } = useApplications();
  const { preferences } = useJobPreferences();

  // Applied counts submissions the extension reported (an application with a
  // sent date), one per job; a job only marked or tailored is not "applied".
  const stats = useMemo(
    () => ({
      applied: countSubmitted(applications || []),
      interviewing: jobs.filter((j) => j.status === 'interviewing').length,
      offered: jobs.filter((j) => j.status === 'offered').length,
      pending: jobs.filter((j) => j.status === 'pending').length,
    }),
    [jobs, applications],
  );
  // A number is shown only once its data has arrived, never a provisional 0.
  const jobCountsLoading = jobsLoading && jobs.length === 0;

  // Candidates for Top Matches: the newest saved jobs still waiting to be applied to.
  const [candidates, setCandidates] = useState<any[]>([]);
  useEffect(() => {
    if (!user) return;
    let live = true;
    (async () => {
      const aliasesPromise = loadCompanyAliases(user.id);
      const { data } = await supabase
        .from('jobs')
        .select('id, title, company, location, url, salary, description, created_at')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(200);
      const aliases = await aliasesPromise;
      // A job whose title is still a bot-check or error page waits out of Top Matches.
      if (live) setCandidates((data ?? []).map((j) => displayJob(j, aliases)).filter(hasRealTitle));
    })();
    return () => {
      live = false;
    };
  }, [user]);

  // Scored from the saved profile (skills, bullets, projects) against each
  // description, ranked by score and the user's preferred locations.
  const topMatches = useMemo(() => {
    if (!profile) return [];
    const preferred = [...preferences.locations, profile.city ?? ''].filter(Boolean);
    return rankTopMatches(candidates, profile, preferred, 10);
  }, [candidates, profile, preferences.locations]);

  // Get the most recent application's job info for interview prep
  const latestApplication = applications?.[0];
  const latestJobTitle = latestApplication?.job?.title;
  const latestCompany = latestApplication?.job?.company;

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">
              Welcome{profile?.first_name ? `, ${profile.first_name}` : ''}!
            </h1>
            <p className="text-muted-foreground mt-1">
              Your AI job application agent is ready to help
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/profile">
                <User className="h-4 w-4 mr-2" />
                Profile
              </Link>
            </Button>
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* AI Provider Status */}
        <AIProviderStatus />

        {/* Last AI refusal (billing / key / rate limit) shown verbatim */}
        <AIProviderHealth />

        {/* Quick Actions */}
        {!profile?.first_name && (
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center">
                    <Sparkles className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium">Complete your profile</p>
                    <p className="text-sm text-muted-foreground">
                      Load your CV data to enable AI-powered applications
                    </p>
                  </div>
                </div>
                <Button asChild>
                  <Link to="/profile">
                    Complete Profile
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <StatsCard
            title="Daily Limit"
            value="∞"
            subtitle="Unlimited applications"
            icon={<Infinity className="h-5 w-5" />}
            valueClassName="text-primary"
          />
          <StatsCard
            title="Pending"
            value={stats.pending}
            loading={jobCountsLoading}
            subtitle="Ready to apply"
            icon={<Target className="h-5 w-5" />}
          />
          <StatsCard
            title="Applied"
            value={loadFailed ? '-' : stats.applied}
            loading={applicationsLoading}
            subtitle="Submissions reported"
            icon={<CheckCircle2 className="h-5 w-5" />}
          />
          <StatsCard
            title="Interviewing"
            value={stats.interviewing}
            loading={jobCountsLoading}
            icon={<MessageCircle className="h-5 w-5" />}
          />
          <StatsCard
            title="Offers"
            value={stats.offered}
            loading={jobCountsLoading}
            icon={<Gift className="h-5 w-5" />}
            valueClassName="text-green-500"
          />
        </div>

        {/* Resume Strength + Generation History side by side */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Resume Strength Analyzer */}
          {profile && (
            <ResumeStrengthAnalyzer profile={profile} />
          )}

          {/* Generation History */}
          <GenerationHistory
            applications={applications || []}
            isLoading={applicationsLoading}
            loadFailed={loadFailed}
            onRetry={fetchApplications}
          />
        </div>

        {/* Top Matches */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Briefcase className="h-5 w-5 text-primary" />
              Top Matches Ready to Apply
            </CardTitle>
            <CardDescription>
              Your saved jobs scored against your profile's skills, bullets and projects, preferred locations first
            </CardDescription>
          </CardHeader>
          <CardContent>
            {topMatches.length > 0 ? (
              <div className="space-y-4">
                <div className="grid gap-3 md:grid-cols-2">
                  {topMatches.map(({ job, match }) => (
                    <a
                      key={job.id}
                      href={job.url || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted hover:border-primary/30 border border-transparent transition-all cursor-pointer group"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium truncate group-hover:text-primary transition-colors">{job.title}</p>
                        <p className="text-sm text-muted-foreground truncate">
                          {job.company}{job.salary ? ` • ${job.salary}` : ''}{job.location ? ` - ${job.location}` : ''}
                        </p>
                      </div>
                      <Badge className="ml-2 bg-primary/10 text-primary shrink-0">
                        <Sparkles className="h-3 w-3 mr-1" />
                        {matchLabel(match)}
                      </Badge>
                    </a>
                  ))}
                </div>
                <Button variant="outline" className="w-full" asChild>
                  <Link to="/jobs">
                    View All Jobs
                    <ArrowRight className="h-4 w-4 ml-2" />
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="text-center py-8">
                <Briefcase className="h-12 w-12 mx-auto text-muted-foreground mb-3" />
                <p className="text-muted-foreground">No jobs yet</p>
                <Button className="mt-4" asChild>
                  <Link to="/jobs">
                    <Zap className="h-4 w-4 mr-2" />
                    Generate Jobs
                  </Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Interview Preparation Tips */}
        {(latestJobTitle || latestCompany) && (
          <InterviewPrepTips
            jobTitle={latestJobTitle}
            company={latestCompany}
          />
        )}

        {/* Quick Start */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" />
              Quick Start Guide
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              <Link
                to="/profile"
                className="flex items-start gap-3 p-4 rounded-lg border bg-card hover:bg-muted/50 hover:border-primary/30 transition-all cursor-pointer"
              >
                <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-bold text-primary">1</span>
                </div>
                <div>
                  <p className="font-medium">Load Your Profile</p>
                  <p className="text-sm text-muted-foreground">
                    Import your CV for AI-tailored applications
                  </p>
                </div>
              </Link>
              <Link
                to="/apply?tab=live"
                className="flex items-start gap-3 p-4 rounded-lg border bg-card hover:bg-muted/50 hover:border-primary/30 transition-all cursor-pointer"
              >
                <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-bold text-primary">2</span>
                </div>
                <div>
                  <p className="font-medium">Find Jobs</p>
                  <p className="text-sm text-muted-foreground">
                    Open Live feed for vacancies from employers' own career boards, or follow a Greenhouse, Lever or Ashby board in Job search
                  </p>
                </div>
              </Link>
              <Link
                to="/jobs"
                className="flex items-start gap-3 p-4 rounded-lg border bg-card hover:bg-muted/50 hover:border-primary/30 transition-all cursor-pointer"
              >
                <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                  <span className="text-sm font-bold text-primary">3</span>
                </div>
                <div>
                  <p className="font-medium">Start Automation</p>
                  <p className="text-sm text-muted-foreground">
                    Let AI apply to jobs while you relax
                  </p>
                </div>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
};

export default Dashboard;
