import React from 'react';
import { AlertTriangle } from 'lucide-react';

const UnusualSpendingBadge = () => {
    return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-expense-bg text-expense border border-expense/25" title="This transaction is unusually high compared to your past spending in this category">
            <AlertTriangle className="w-3 h-3" />
            Unusual spending
        </span>
    );
};

export default UnusualSpendingBadge;
