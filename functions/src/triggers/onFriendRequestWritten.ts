import * as admin from "firebase-admin";
import * as functions from "firebase-functions";
import { createNotification, NotificationPayload } from "../automations/notificationSender";

type FriendRequest = admin.firestore.DocumentData | undefined;

/**
 * Decide who hears about a friend request change: the receiver when it is
 * sent, the sender when it is accepted. Declines and removals stay silent.
 */
export function friendRequestNotification(
  before: FriendRequest,
  after: FriendRequest,
  nameOf: { sender: string; receiver: string },
): NotificationPayload | null {
  if (!after) return null;
  if (!before && after.status === "pending") {
    return {
      userId: after.receiverId,
      type: "message",
      title: "New friend request",
      message: `${nameOf.sender} wants to be your friend.`,
      link: "/friends",
    };
  }
  if (before?.status === "pending" && after.status === "accepted") {
    return {
      userId: after.senderId,
      type: "message",
      title: "Friend request accepted",
      message: `${nameOf.receiver} accepted your friend request.`,
      link: "/friends",
    };
  }
  return null;
}

export const onFriendRequestWritten = functions.firestore
  .document("friendRequests/{requestId}")
  .onWrite(async (change) => {
    const after = change.after.data();
    if (!after) return null;

    // Names come from the server-written leaderboard, not from the client's request.
    const board = admin.firestore().collection("leaderboard");
    const [sender, receiver] = await Promise.all([
      board.doc(after.senderId).get(),
      board.doc(after.receiverId).get(),
    ]);
    const notification = friendRequestNotification(change.before.data(), after, {
      sender: sender.data()?.name || "A classmate",
      receiver: receiver.data()?.name || "A classmate",
    });
    if (notification) await createNotification(notification);
    return null;
  });
