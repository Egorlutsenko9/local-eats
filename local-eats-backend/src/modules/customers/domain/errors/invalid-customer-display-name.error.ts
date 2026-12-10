import { DomainError } from '../../../../shared/domain/errors/domain.error';

export class InvalidCustomerDisplayNameError extends DomainError {
    readonly code = 'INVALID_CUSTOMER_DISPLAY_NAME';

    constructor(message: string) {
        super(message);
    }
}
