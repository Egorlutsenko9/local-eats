import { ValueObject } from '../../../../shared/domain/value-objects/value-object.base';
import { InvalidCustomerDisplayNameError } from '../errors/invalid-customer-display-name.error';

type CustomerDisplayNameProps = {
    value: string;
};

export class CustomerDisplayName extends ValueObject<CustomerDisplayNameProps> {
    private static readonly MAX_LENGTH = 100;

    private constructor(props: CustomerDisplayNameProps) {
        super(props);
    }

    // Hydrate previously saved values without applying newer input rules.
    // All new or edited user input must still go through create().
    static restore(value: string): CustomerDisplayName {
        return new CustomerDisplayName({ value });
    }

    static create(value: string): CustomerDisplayName {
        const trimmed = value.trim();

        if (!trimmed) {
            throw new InvalidCustomerDisplayNameError('Display name must not be empty');
        }

        if (trimmed.length > CustomerDisplayName.MAX_LENGTH) {
            throw new InvalidCustomerDisplayNameError(`Display name must not exceed ${CustomerDisplayName.MAX_LENGTH} characters`);
        }

        if (/\p{Nd}/u.test(trimmed)) {
            throw new InvalidCustomerDisplayNameError('Display name must not contain digits');
        }

        return new CustomerDisplayName({ value: trimmed });
    }

    get value(): string {
        return this.props.value;
    }
}
