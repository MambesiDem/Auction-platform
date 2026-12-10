// Shared by sign-up and "Start selling", so both show the same seller types.
export const SELLER_TYPES = [
    {
        value: 'INDIVIDUAL',
        title: 'Individual',
        text: 'You sell your own items, second-hand goods or things you make.',
        needs: 'ID document and a bank account in your name',
    },
    {
        value: 'INFORMAL_BUSINESS',
        title: 'Small or informal business',
        text: 'A stall, home business or independent trader. Registration is not required.',
        needs: 'Owner ID, trading name and a bank account',
    },
    {
        value: 'REGISTERED_BUSINESS',
        title: 'Registered business',
        text: 'A company or registered trader with its own trading name.',
        needs: 'Company registration number, director ID and a business bank account',
    },
];