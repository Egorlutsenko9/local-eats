export type ComplaintStatus =
  | "REGISTERED"
  | "IN_REVIEW"
  | "WAITING_RESTAURANT"
  | "RESOLVED"
  | "REJECTED";
export type ComplaintAction =
  | "START_REVIEW"
  | "REQUEST_RESTAURANT"
  | "RESPOND"
  | "RESOLVE"
  | "REJECT";
export type ComplaintSnapshot = {
  id: string;
  orderId: string;
  restaurantId: string;
  requesterUserId: string;
  registrationKey: string;
  description: string;
  status: ComplaintStatus;
  version: number;
  restaurantResponse: string | null;
  resolutionReason: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};
export function transitionComplaint(
  current: ComplaintSnapshot,
  action: ComplaintAction,
  reason: string,
  now: Date,
): ComplaintSnapshot {
  const text = reason.trim();
  let status: ComplaintStatus;
  if (action === "START_REVIEW" && current.status === "REGISTERED")
    status = "IN_REVIEW";
  else if (
    action === "REQUEST_RESTAURANT" &&
    current.status === "IN_REVIEW" &&
    text
  )
    status = "WAITING_RESTAURANT";
  else if (
    action === "RESPOND" &&
    current.status === "WAITING_RESTAURANT" &&
    text
  )
    status = "IN_REVIEW";
  else if (action === "RESOLVE" && current.status === "IN_REVIEW" && text)
    status = "RESOLVED";
  else if (action === "REJECT" && current.status === "IN_REVIEW" && text)
    status = "REJECTED";
  else
    throw new Error("Invalid complaint transition or missing decision reason");
  return {
    ...current,
    status,
    version: current.version + 1,
    updatedAt: now,
    restaurantResponse:
      action === "RESPOND" ? text : current.restaurantResponse,
    resolutionReason: ["RESOLVED", "REJECTED"].includes(status)
      ? text
      : current.resolutionReason,
    resolvedAt: ["RESOLVED", "REJECTED"].includes(status)
      ? now
      : current.resolvedAt,
  };
}
