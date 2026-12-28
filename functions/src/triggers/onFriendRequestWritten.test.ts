import assert from "node:assert/strict";
import test from "node:test";
import { friendRequestNotification } from "./onFriendRequestWritten";
import { buildRiskResponseUpdate } from "./riskTriggers";

const names = { sender: "Ana", receiver: "Ben" };
const pending = { senderId: "ana", receiverId: "ben", status: "pending" };

test("a new friend request notifies the receiver", () => {
  const notification = friendRequestNotification(undefined, pending, names);
  assert.equal(notification?.userId, "ben");
  assert.match(notification?.message ?? "", /Ana/);
  assert.equal(notification?.link, "/friends");
});

test("accepting notifies the sender; declining and deleting stay silent", () => {
  assert.equal(friendRequestNotification(pending, { ...pending, status: "accepted" }, names)?.userId, "ana");
  assert.equal(friendRequestNotification(pending, { ...pending, status: "declined" }, names), null);
  assert.equal(friendRequestNotification(pending, undefined, names), null);
});

test("only the at_risk band pauses a student, and leaving it lifts the pause", () => {
  assert.equal(buildRiskResponseUpdate("at_risk").teacherAckRequired, true);
  assert.equal(buildRiskResponseUpdate("at_risk").teacherAcknowledged, false);
  for (const status of ["critical", "intervene", "watch", "safe"] as const) {
    assert.equal(buildRiskResponseUpdate(status).teacherAckRequired, false, status);
  }
  for (const status of ["intervene", "watch", "safe"] as const) {
    assert.deepEqual(buildRiskResponseUpdate(status).lockedFeatures, [], status);
  }
});
