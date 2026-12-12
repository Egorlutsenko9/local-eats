import { RefundPaymentUseCase } from "./refund-payment.use-case";
import { RefundPaymentCommand } from "./refund-payment.command";
import {
  createMockPaymentRepository,
  createMockOrderPaymentWriter,
  createMockEventPublisher,
} from "../../../__tests__/_helpers/mocks";
import {
  buildPayment,
  TEST_PAYMENT_ID,
} from "../../../__tests__/_helpers/builders";
import { PaymentStatus } from "../../../domain/enums/payment-status.enum";
describe("RefundPaymentUseCase", () => {
  const payments = createMockPaymentRepository();
  const orders = createMockOrderPaymentWriter();
  const events = createMockEventPublisher();
  const attempts = { requestRefund: jest.fn() };
  const useCase = new RefundPaymentUseCase(
    payments,
    orders,
    events,
    { run: async (work) => work() },
    attempts as never,
  );
  beforeEach(() => {
    jest.resetAllMocks();
  });
  it("requests a durable refund without prematurely marking provider settlement", async () => {
    payments.findById.mockResolvedValue(
      buildPayment({ status: PaymentStatus.PAID }),
    );
    await useCase.execute(
      RefundPaymentCommand.create({
        paymentId: TEST_PAYMENT_ID,
        actorUserId: "admin",
      }),
    );
    expect(attempts.requestRefund).toHaveBeenCalledWith(TEST_PAYMENT_ID);
    expect(payments.update).not.toHaveBeenCalled();
    expect(orders.updateOrderPaymentStatus).not.toHaveBeenCalled();
  });
  it("rejects missing payment", async () => {
    payments.findById.mockResolvedValue(null);
    await expect(
      useCase.execute(
        RefundPaymentCommand.create({
          paymentId: TEST_PAYMENT_ID,
          actorUserId: "admin",
        }),
      ),
    ).rejects.toThrow();
    expect(attempts.requestRefund).not.toHaveBeenCalled();
  });
  it("rejects an unpaid payment", async () => {
    payments.findById.mockResolvedValue(
      buildPayment({ status: PaymentStatus.PENDING }),
    );
    await expect(
      useCase.execute(
        RefundPaymentCommand.create({
          paymentId: TEST_PAYMENT_ID,
          actorUserId: "admin",
        }),
      ),
    ).rejects.toThrow();
  });
});
