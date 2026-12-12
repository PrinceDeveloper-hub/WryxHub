import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";

export function useEmails() {
  const sendInvite = useMutation(api.emails.sendInviteEmail);
  const sendReport = useMutation(api.emails.sendReportNotification);
  const sendRoomInvite = useMutation(api.emails.sendRoomInvite);

  return {
    async inviteUser(email: string, workspaceName: string, inviterName: string, inviteLink: string) {
      return await sendInvite({ email, workspaceName, inviterName, inviteLink });
    },

    async notifyAdmins(adminEmails: string[], reportSubject: string, reporterName: string, severity: string) {
      return await sendReport({ adminEmails, reportSubject, reporterName, severity });
    },

    async inviteToRoom(email: string, roomName: string, hostName: string, roomLink: string) {
      return await sendRoomInvite({ email, roomName, hostName, roomLink });
    },
  };
}