import { UpdateCustomerProfileUseCase } from "../../src/modules/customers/application/use-cases/update-customer-profile/update-customer-profile.use-case";
import { UpdateCustomerProfileCommand } from "../../src/modules/customers/application/use-cases/update-customer-profile/update-customer-profile.command";
import {
  buildCustomerProfile,
  TEST_USER_ID,
} from "../../src/modules/customers/__tests__/_helpers/builders";
import {
  createMockCustomerProfileRepository,
  createMockEventPublisher,
} from "../../src/modules/customers/__tests__/_helpers/mocks";
import { CustomerProfileMapper } from "../../src/modules/customers/infrastructure/persistence/customer-profile.mapper";
import { CustomerDisplayName } from "../../src/modules/customers/domain/value-objects/customer-display-name.vo";

describe("LOC-27 profile acceptance criteria", () => {
  test("TC-34: a legacy name with digits remains readable and can be corrected", async () => {
    const original = buildCustomerProfile();
    const persisted = {
      ...CustomerProfileMapper.toPersistence(original),
      displayName: "Олена2",
    };
    const profile = CustomerProfileMapper.toDomain(persisted);
    expect(profile.displayName?.value).toBe("Олена2");
    const repository = createMockCustomerProfileRepository();
    repository.findByUserId.mockResolvedValue(profile);
    repository.save.mockResolvedValue(undefined);
    const publisher = createMockEventPublisher();
    publisher.publishAll.mockResolvedValue(undefined);
    await new UpdateCustomerProfileUseCase(repository, publisher, {
      run: async (work) => work(),
    }).execute(
      UpdateCustomerProfileCommand.create({
        userId: TEST_USER_ID,
        displayName: "Олена Коваль",
      }),
    );
    expect(profile.displayName?.value).toBe("Олена Коваль");
    expect(repository.save).toHaveBeenCalledWith(profile);
    expect(() => CustomerDisplayName.create("Олена2")).toThrow(
      "must not contain digits",
    );
  });
  test("TC-24: invalid edit neither changes nor saves the existing profile", async () => {
    const profile = buildCustomerProfile();
    const originalName = profile.displayName?.value;
    const originalAvatar = profile.avatarUrl;
    const originalUpdatedAt = profile.updatedAt;
    const repository = createMockCustomerProfileRepository();
    repository.findByUserId.mockResolvedValue(profile);
    const publisher = createMockEventPublisher();
    const useCase = new UpdateCustomerProfileUseCase(repository, publisher, {
      run: async (work) => work(),
    });
    await expect(
      useCase.execute(
        UpdateCustomerProfileCommand.create({
          userId: TEST_USER_ID,
          displayName: "123",
          avatarUrl: "https://example.com/new.png",
        }),
      ),
    ).rejects.toThrow("must not contain digits");
    expect(profile.displayName?.value).toBe(originalName);
    expect(profile.avatarUrl).toBe(originalAvatar);
    expect(profile.updatedAt).toEqual(originalUpdatedAt);
    expect(repository.save).not.toHaveBeenCalled();
    expect(publisher.publishAll).not.toHaveBeenCalled();
  });

  test("a valid edit saves the new name and publishes one profile event", async () => {
    const profile = buildCustomerProfile();
    const repository = createMockCustomerProfileRepository();
    repository.findByUserId.mockResolvedValue(profile);
    repository.save.mockResolvedValue(undefined);
    const publisher = createMockEventPublisher();
    publisher.publishAll.mockResolvedValue(undefined);
    await new UpdateCustomerProfileUseCase(repository, publisher, {
      run: async (work) => work(),
    }).execute(
      UpdateCustomerProfileCommand.create({
        userId: TEST_USER_ID,
        displayName: "Олена Коваль",
      }),
    );
    expect(profile.displayName?.value).toBe("Олена Коваль");
    expect(repository.save).toHaveBeenCalledWith(profile);
    expect(publisher.publishAll).toHaveBeenCalledTimes(1);
  });
});
