import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { applySummaryEmail, type ApplyOutcome } from "../_shared/december11.ts";
import { jobOutcomeUpdate, needsYouUpdate } from "../_shared/december14.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Input validation limits
const MAX_JOB_IDS = 100;
const MAX_EMAIL_LENGTH = 254;

// Validate string input
function validateString(value: any, maxLength: number, fieldName: string): string {
  if (typeof value !== 'string') {
    return '';
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    return trimmed.substring(0, maxLength);
  }
  return trimmed;
}

// Validate email format
function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email) && email.length <= MAX_EMAIL_LENGTH;
}

interface BackgroundApplyRequest {
  jobIds: string[];
  userProfile: any;
  sendConfirmationEmail: boolean;
  userEmail?: string;
}

// Helper function to verify JWT and extract user ID
async function verifyAndGetUserId(req: Request, supabase: any): Promise<string> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader) {
    throw new Error('Missing authorization header');
  }
  
  const token = authHeader.replace('Bearer ', '');
  const { data: { user }, error } = await supabase.auth.getUser(token);
  
  if (error || !user) {
    throw new Error('Unauthorized: Invalid or expired token');
  }
  
  return user.id;
}

// Validate the request payload
function validateRequest(data: any): BackgroundApplyRequest {
  // Validate jobIds array
  if (!Array.isArray(data.jobIds)) {
    throw new Error('jobIds must be an array');
  }
  if (data.jobIds.length === 0) {
    throw new Error('jobIds cannot be empty');
  }
  if (data.jobIds.length > MAX_JOB_IDS) {
    throw new Error(`Maximum ${MAX_JOB_IDS} jobs per batch allowed`);
  }
  
  // Validate each job ID is a valid UUID-like string
  const jobIds = data.jobIds.slice(0, MAX_JOB_IDS).map((id: any) => {
    if (typeof id !== 'string' || id.length > 100) {
      throw new Error('Invalid job ID format');
    }
    return id.trim();
  });
  
  // Validate user profile exists
  if (!data.userProfile || typeof data.userProfile !== 'object') {
    throw new Error('userProfile is required');
  }
  
  // Validate optional email
  let userEmail: string | undefined;
  if (data.userEmail) {
    userEmail = validateString(data.userEmail, MAX_EMAIL_LENGTH, 'userEmail');
    if (userEmail && !isValidEmail(userEmail)) {
      throw new Error('Invalid userEmail format');
    }
  }
  
  return {
    jobIds,
    userProfile: data.userProfile, // Profile validation happens in tailor-application
    sendConfirmationEmail: !!data.sendConfirmationEmail,
    userEmail,
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Verify JWT and get authenticated user ID
    const userId = await verifyAndGetUserId(req, supabase);

    // Parse and validate request
    const rawData = await req.json();
    const { jobIds, userProfile, sendConfirmationEmail, userEmail } = validateRequest(rawData);

    console.log(`Starting background apply for ${jobIds.length} jobs for user ${userId}`);

    // Get jobs to process
    const { data: jobs, error: jobsError } = await supabase
      .from("jobs")
      .select("*")
      .in("id", jobIds)
      .eq("user_id", userId);

    if (jobsError || !jobs) {
      throw new Error(`Failed to fetch jobs: ${jobsError?.message}`);
    }

    // 11 Dec: a job is done only when tailoring reports complete: true and
    // both PDFs are stored. Anything else is "needs you" with its reason and
    // is never sent with the base CV.
    const authorization = req.headers.get("authorization") || "";
    const results: any[] = [];
    const needsYou: any[] = [];
    const outcomes: ApplyOutcome[] = [];
    const base64ToBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const safeName = (name: unknown, fallback: string) => String(name || fallback).replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 120) || fallback;

    const processJob = async (job: any) => {
      // 14 Dec: a held job is saved on its own row as "needs_you" with the
      // reason and time, so the queue shows it. It is never marked applied.
      const hold = async (reason: string) => {
        const saved = needsYouUpdate(reason);
        const { error: holdError } = await supabase.from("jobs").update(saved).eq("id", job.id).eq("user_id", userId);
        if (holdError) console.error(`Could not save "needs you" for job ${job.id}: ${holdError.message}`);
        needsYou.push({ jobId: job.id, title: job.title, company: job.company, status: "needs_you", reason: saved.needs_you_reason, at: saved.needs_you_at, saved: !holdError });
        outcomes.push({ title: job.title, company: job.company, complete: false, reason: saved.needs_you_reason });
        console.warn(`Needs you: ${job.title} at ${job.company}: ${saved.needs_you_reason}`);
      };
      try {
        console.log(`Processing job: ${job.title} at ${job.company}`);

        // The caller's own sign-in is forwarded, so tailoring reads that
        // account's saved profile and nobody else's.
        const tailorResponse = await fetch(`${supabaseUrl}/functions/v1/tailor-application`, {
          method: "POST",
          headers: { Authorization: authorization, "Content-Type": "application/json" },
          body: JSON.stringify({
            jobTitle: job.title,
            company: job.company,
            description: job.description || "",
            requirements: job.requirements || [],
            location: job.location || "",
            userProfile,
            includeReferral: true,
          }),
        });
        const tailoredData = await tailorResponse.json().catch(() => null);
        if (!tailorResponse.ok) return hold(String(tailoredData?.incompleteReason || tailoredData?.error || `Tailoring failed (${tailorResponse.status}).`));
        const outcome = jobOutcomeUpdate(tailoredData);
        if (!outcome.applied) return hold(outcome.update.needs_you_reason);

        // Both PDFs are stored before the job counts.
        const applicationId = crypto.randomUUID();
        const folder = `${userId}/applications/${applicationId}`;
        const files = [
          [safeName(tailoredData.resumePdfFileName, "CV.pdf"), tailoredData.resumePdf],
          [safeName(tailoredData.coverLetterPdfFileName, "Cover_Letter.pdf"), tailoredData.coverLetterPdf],
        ];
        for (const [name, b64] of files) {
          const { error: uploadError } = await supabase.storage.from("cvs").upload(`${folder}/${name}`, base64ToBytes(b64), { contentType: "application/pdf", upsert: true });
          if (uploadError) {
            await supabase.storage.from("cvs").remove(files.map(([n]) => `${folder}/${n}`));
            return hold(`The PDFs could not be stored: ${uploadError.message}`);
          }
        }

        const { data: application, error: appError } = await supabase
          .from("applications")
          .insert({
            id: applicationId,
            user_id: userId,
            job_id: job.id,
            tailored_resume: tailoredData.tailoredResume,
            tailored_cover_letter: tailoredData.tailoredCoverLetter,
            referral_email: tailoredData.referralEmail,
            status: "applied",
            applied_at: new Date().toISOString(),
          })
          .select()
          .single();
        if (appError) {
          await supabase.storage.from("cvs").remove(files.map(([n]) => `${folder}/${n}`));
          return hold(`The application could not be saved: ${appError.message}`);
        }

        await supabase
          .from("jobs")
          .update({ ...outcome.update, match_score: tailoredData.matchScore })
          .eq("id", job.id)
          .eq("user_id", userId);

        results.push({
          jobId: job.id,
          applicationId: application.id,
          title: job.title,
          company: job.company,
          matchScore: tailoredData.matchScore,
          complete: true,
          files: files.map(([n]) => `${folder}/${n}`),
          success: true,
        });
        outcomes.push({ title: job.title, company: job.company, complete: true, stored: true, matchScore: tailoredData.matchScore });
        console.log(`Successfully applied to ${job.title} at ${job.company}`);
      } catch (error) {
        console.error(`Error processing job ${job.id}:`, error);
        await hold(error instanceof Error ? error.message : "Unknown error");
      }
    };

    // Process jobs in batches of 3 to avoid rate limiting
    for (let i = 0; i < jobs.length; i += 3) {
      const batch = jobs.slice(i, i + 3);
      await Promise.all(batch.map(processJob));
      if (i + 3 < jobs.length) await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    // The email counts only complete, stored jobs and lists the rest apart as not sent.
    if (sendConfirmationEmail && userEmail && outcomes.length > 0) {
      const email = applySummaryEmail(outcomes);
      await supabase.from("sent_emails").insert({
        user_id: userId,
        email_type: "application",
        recipient: userEmail,
        subject: email.subject,
        body: email.body,
        delivered: true,
      });
    }

    console.log(`Background apply completed: ${results.length} submitted, ${needsYou.length} need you`);

    return new Response(
      JSON.stringify({
        success: true,
        applied: results.length,
        failed: needsYou.length,
        results,
        needsYou,
        errors: needsYou.map((n) => ({ jobId: n.jobId, title: n.title, company: n.company, error: n.reason })),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error) {
    console.error("Error in background-apply:", error);
    const status = error instanceof Error && error.message.includes('Unauthorized') ? 401 : 500;
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
