import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY ?? "re_dummy_key_for_typecheck");

export default {
  send: async (args: { to: string; subject: string; html: string }) => {
    if (!process.env.RESEND_API_KEY) {
      console.warn("RESEND_API_KEY not set, skipping email send");
      return { id: "mock" };
    }
    const { data, error } = await resend.emails.send({
      from: "WryxHub <noreply@wryxhub.com>",
      to: args.to,
      subject: args.subject,
      html: args.html,
    });
    if (error) throw new Error(error.message);
    return data;
  },
};