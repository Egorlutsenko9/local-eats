import { transitionComplaint, type ComplaintSnapshot } from "./complaint";
const complaint = (
  overrides: Partial<ComplaintSnapshot> = {},
): ComplaintSnapshot => ({
  id: "c",
  orderId: "o",
  restaurantId: "r",
  requesterUserId: "u",
  registrationKey: "k",
  description: "Cold food",
  status: "REGISTERED",
  version: 0,
  restaurantResponse: null,
  resolutionReason: null,
  resolvedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ...overrides,
});
describe("Complaint state lifecycle", () => {
  it("forbids resolving a complaint before review", () => {
    expect(() =>
      transitionComplaint(
        complaint(),
        "RESOLVE",
        "Refund approved",
        new Date(),
      ),
    ).toThrow();
  });
  it("starts review and increments its persisted version", () => {
    const result = transitionComplaint(
      complaint(),
      "START_REVIEW",
      "",
      new Date(100),
    );
    expect(result.status).toBe("IN_REVIEW");
    expect(result.version).toBe(1);
  });
  it("supports waiting for a restaurant response then returning to review", () => {
    const waiting = transitionComplaint(
      complaint({ status: "IN_REVIEW" }),
      "REQUEST_RESTAURANT",
      "Explain the delay",
      new Date(100),
    );
    const result = transitionComplaint(
      waiting,
      "RESPOND",
      "Kitchen delay",
      new Date(200),
    );
    expect(result.status).toBe("IN_REVIEW");
    expect(result.restaurantResponse).toBe("Kitchen delay");
    expect(result.version).toBe(2);
  });
  it("requires a reason and date for a final decision", () => {
    expect(() =>
      transitionComplaint(
        complaint({ status: "IN_REVIEW" }),
        "RESOLVE",
        " ",
        new Date(),
      ),
    ).toThrow();
    const result = transitionComplaint(
      complaint({ status: "IN_REVIEW" }),
      "REJECT",
      "Delivery confirmed",
      new Date(200),
    );
    expect(result.status).toBe("REJECTED");
    expect(result.resolutionReason).toBe("Delivery confirmed");
    expect(result.resolvedAt).toEqual(new Date(200));
  });
  it("does not mutate a final decision", () => {
    expect(() =>
      transitionComplaint(
        complaint({ status: "RESOLVED" }),
        "START_REVIEW",
        "",
        new Date(),
      ),
    ).toThrow();
  });
});
