import React, { useState } from 'react';
import { Banknote, CreditCard, Landmark, Pencil, Smartphone, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { MAX_AMOUNT, TOO_LARGE } from '../lib/planning';
import { ACCOUNT_KINDS, deleteMoneyAccount, getMoneyAccounts, isSetupNeeded, saveMoneyAccount } from '../services/planning';
import { useLoad } from '../hooks/useLoad';
import { formatCurrency } from '../lib/formatters';
import ConfirmModal from '../components/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import Sheet, { Field, inputClass } from '../components/planning/Sheet';
import { IconButton, ListSkeleton, LoadError, PageHeader, SetupNeeded } from '../components/planning/PageStates';

const KIND_ICON = { cash: Banknote, upi: Smartphone, card: CreditCard, bank: Landmark };
const kindLabel = (kind) => ACCOUNT_KINDS.find((k) => k.id === kind)?.label || kind;
const signed = (n) => `${n < 0 ? '−' : ''}${formatCurrency(Math.abs(n))}`;

const Accounts = () => {
    const { data: accounts, error, loading, reload } = useLoad(getMoneyAccounts);
    const [sheet, setSheet] = useState(null);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(null);

    // Editing a field clears its error message
    const set = (key, value) => {
        setSheet((s) => ({ ...s, [key]: value }));
        setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
    };
    const openNew = () => { setErrors({}); setSheet({ name: '', kind: 'upi', opening_balance: '' }); };
    const openEdit = (a) => { setErrors({}); setSheet({ id: a.id, name: a.name, kind: a.kind, opening_balance: String(a.opening_balance) }); };

    const submit = async () => {
        const opening = sheet.opening_balance === '' ? 0 : parseFloat(sheet.opening_balance);
        const errs = {};
        if (!sheet.name.trim()) errs.name = 'Name it, like "HDFC savings" or "Wallet".';
        if (Number.isNaN(opening)) errs.opening_balance = 'Enter a number, or leave it empty.';
        else if (Math.abs(opening) > MAX_AMOUNT) errs.opening_balance = TOO_LARGE;
        setErrors(errs);
        if (Object.keys(errs).length) return;
        setSaving(true);
        try {
            await saveMoneyAccount(sheet.id, { name: sheet.name.trim(), kind: sheet.kind, opening_balance: Math.round(opening * 100) / 100 });
            toast.success(sheet.id ? 'Account updated' : 'Account added');
            setSheet(null);
            reload();
        } catch (err) {
            toast.error(/duplicate/i.test(err.message) ? 'You already have an account with that name.' : err.message || 'Could not save the account.');
        } finally {
            setSaving(false);
        }
    };

    const confirmDelete = async () => {
        try {
            await deleteMoneyAccount(deleting.id);
            toast.success(`Deleted ${deleting.name}`);
            reload();
        } catch (err) {
            toast.error(err.message || 'Could not delete the account.');
        } finally {
            setDeleting(null);
        }
    };

    const ready = accounts && !error;
    const total = (accounts || []).reduce((s, a) => s + Number(a.balance), 0);
    return (
        <div className="space-y-5 page-enter">
            <PageHeader
                title="Accounts"
                subtitle={ready && accounts.length ? `Total balance ${signed(total)}` : 'Cash, UPI, cards and bank accounts in one place'}
                actionLabel={ready ? 'Add account' : undefined}
                onAction={openNew}
            />

            {loading ? <ListSkeleton /> : isSetupNeeded(error) ? <SetupNeeded feature="Accounts" /> : error ? <LoadError onRetry={reload} /> : accounts.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card shadow-card">
                    <EmptyState
                        icon={<Wallet size={30} />}
                        title="No accounts yet"
                        description="Add where your money sits, like cash, a UPI app or a bank account. Pick it when you add a transaction to see each balance."
                        ctaLabel="Add an account"
                        onCta={openNew}
                    />
                </div>
            ) : (
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {accounts.map((a) => {
                        const Icon = KIND_ICON[a.kind] || Wallet;
                        const balance = Number(a.balance);
                        return (
                            <li key={a.id} className="rounded-2xl border border-border bg-card shadow-card p-4">
                                <div className="flex items-start gap-3">
                                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                        <Icon size={18} />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold text-foreground">{a.name}</p>
                                        <p className="text-xs text-muted-foreground">
                                            {kindLabel(a.kind)} · {a.transaction_count} {a.transaction_count === 1 ? 'transaction' : 'transactions'}
                                        </p>
                                    </div>
                                    <div className="-mr-1 -mt-1 flex">
                                        <IconButton label={`Edit ${a.name}`} onClick={() => openEdit(a)}><Pencil size={15} /></IconButton>
                                        <IconButton label={`Delete ${a.name}`} onClick={() => setDeleting(a)} tone="danger"><Trash2 size={15} /></IconButton>
                                    </div>
                                </div>
                                <p className={`mt-3 amount text-2xl font-bold ${balance < 0 ? 'text-expense' : 'text-foreground'}`}>{signed(balance)}</p>
                                <p className="text-xs text-muted-foreground">Opening balance {signed(Number(a.opening_balance))}</p>
                            </li>
                        );
                    })}
                </ul>
            )}

            <Sheet isOpen={Boolean(sheet)} title={sheet?.id ? 'Edit account' : 'Add account'} onClose={() => setSheet(null)} onSubmit={submit} saving={saving}>
                {sheet && (
                    <>
                        <fieldset>
                            <legend className="mb-1.5 block text-sm font-medium text-muted-foreground">Type</legend>
                            <div className="grid grid-cols-4 gap-1.5">
                                {ACCOUNT_KINDS.map((k) => {
                                    const Icon = KIND_ICON[k.id];
                                    return (
                                        <button
                                            key={k.id}
                                            type="button"
                                            aria-pressed={sheet.kind === k.id}
                                            onClick={() => set('kind', k.id)}
                                            className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg border text-xs font-semibold ${sheet.kind === k.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:bg-muted'}`}
                                        >
                                            <Icon size={16} /> {k.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </fieldset>
                        <Field id="account-name" label="Name" error={errors.name}>
                            <input id="account-name" value={sheet.name} onChange={(e) => set('name', e.target.value)} placeholder="HDFC savings" maxLength={60} className={inputClass} />
                        </Field>
                        <Field id="account-opening" label="Current balance (₹)" error={errors.opening_balance} hint="What's in it today, before the transactions you add from now on.">
                            <input id="account-opening" type="number" inputMode="decimal" step="0.01" value={sheet.opening_balance} onChange={(e) => set('opening_balance', e.target.value)} placeholder="0" className={inputClass} />
                        </Field>
                    </>
                )}
            </Sheet>

            <ConfirmModal
                isOpen={Boolean(deleting)}
                title={`Delete ${deleting?.name || 'this account'}?`}
                message="Its transactions stay; they just won't belong to an account any more."
                confirmLabel="Delete"
                onConfirm={confirmDelete}
                onClose={() => setDeleting(null)}
            />
        </div>
    );
};

export default Accounts;
