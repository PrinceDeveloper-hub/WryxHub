import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const sendInviteEmail = mutation({
  args: {
    email: v.string(),
    workspaceName: v.string(),
    inviterName: v.string(),
    inviteLink: v.string(),
  },
  handler: async (_ctx, args) => {
    const resend = new (await import("resend")).Resend(process.env.RESEND_API_KEY);
    await resend.emails.send({
      from: "WryxHub <noreply@wryxhub.com>",
      to: args.email,
      subject: `You're invited to ${args.workspaceName}`,
      html: `
        <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #1a1a1a;">You're invited to ${args.workspaceName}</h1>
          <p>${args.inviterName} invited you to join their workspace on WryxHub.</p>
          <p>
            <a href="${args.inviteLink}" 
               style="display: inline-block; background: #5b7cf0; color: white; padding: 12px 24px; 
                      text-decoration: none; border-radius: 6px; font-weight: 500;">
              Accept Invitation
            </a>
          </p>
          <p style="color: #666; font-size: 14px;">
            This invitation expires in 7 days. If you didn't expect this, you can safely ignore this email.
          </p>
        </div>
      `,
    });
  },
});

export const sendReportNotification = mutation({
  args: {
    adminEmails: v.array(v.string()),
    reportSubject: v.string(),
    reporterName: v.string(),
    severity: v.string(),
  },
  handler: async (_ctx, args) => {
    const resend = new (await import("resend")).Resend(process.env.RESEND_API_KEY);
    await Promise.all(
      args.adminEmails.map((email) =>
        resend.emails.send({
          from: "WryxHub <noreply@wryxhub.com>",
          to: email,
          subject: `[${args.severity}] New Report: ${args.reportSubject}`,
          html: `
            <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
              <h1 style="color: #1a1a1a;">New Moderation Report</h1>
              <p><strong>Reporter:</strong> ${args.reporterName}</p>
              <p><strong>Subject:</strong> ${args.reportSubject}</p>
              <p><strong>Severity:</strong> 
                <span style="background: ${args.severity === "High" ? "#ef4444" : args.severity === "Medium" ? "#f59e0b" : "#22c55e"}; 
                             color: white; padding: 2px 8px; border-radius: 4px; font-size: 12px;">
                  ${args.severity}
                </span>
              </p>
              <p>
                <a href="${process.env.CONVEX_SITE_URL}/admin/moderation" 
                   style="display: inline-block; background: #5b7cf0; color: white; padding: 12px 24px; 
                          text-decoration: none; border-radius: 6px; font-weight: 500;">
                  Review Report
                </a>
              </p>
            </div>
          `,
        })
      )
    );
  },
});

export const sendRoomInvite = mutation({
  args: {
    email: v.string(),
    roomName: v.string(),
    hostName: v.string(),
    roomLink: v.string(),
  },
  handler: async (_ctx, args) => {
    const resend = new (await import("resend")).Resend(process.env.RESEND_API_KEY);
    await resend.emails.send({
      from: "WryxHub <noreply@wryxhub.com>",
      to: args.email,
      subject: `${args.hostName} invited you to "${args.roomName}"`,
      html: `
        <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #1a1a1a;">Room Invitation</h1>
          <p>${args.hostName} invited you to join <strong>${args.roomName}</strong> on WryxHub.</p>
          <p>
            <a href="${args.roomLink}" 
               style="display: inline-block; background: #5b7cf0; color: white; padding: 12px 24px; 
                      text-decoration: none; border-radius: 6px; font-weight: 500;">
              Join Room
            </a>
          </p>
        </div>
      `,
    });
  },
});