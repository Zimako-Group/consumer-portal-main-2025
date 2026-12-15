import { ArrowUpRight, ChevronRight, Copy, CreditCard, Hash, HelpCircle, Layers, Mail, UserRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { NotificationPreferences, type PreferencesProps } from './Settings';
import type { Navigate } from './consumerNavigation';
import '../styles/userAccount.css';

interface UserAccountProps extends PreferencesProps {
  userName: string;
  userEmail: string;
  accountHolder: string;
  accountNumber: string;
  accountType: string;
  accountStatus?: string;
  lastPaymentDate?: string;
  lastAmountPaid: string;
  navigate: Navigate;
}

export default function UserAccount({
  userName, userEmail, accountHolder, accountNumber, accountType, accountStatus,
  lastPaymentDate, lastAmountPaid, preferences, onSave, navigate,
}: UserAccountProps) {
  const initials = userName.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase();
  const status = accountNumber ? accountStatus : 'No account linked';
  const hasPayment = lastAmountPaid !== 'Unavailable';
  const hideAmounts = sessionStorage.getItem('hideAmounts') === 'true';
  const accountDetails = [
    { label: 'Account holder', value: accountHolder || 'Unavailable', icon: UserRound },
    { label: 'Account number', value: accountNumber || 'Not linked', icon: Hash },
    { label: 'Account type', value: accountType, icon: Layers },
  ];

  async function copyAccountNumber() {
    try {
      await navigator.clipboard.writeText(accountNumber);
      toast.success('Account number copied');
    } catch {
      toast.error('Could not copy your account number. You can select and copy it manually.');
    }
  }

  return (
    <div className="account-page">
      <section className="account-profile" aria-labelledby="account-profile-name">
        <div className="account-monogram" aria-hidden="true">{initials || <UserRound size={30} />}</div>
        <div className="account-profile-text">
          <h2 id="account-profile-name">{userName || 'Your profile'}</h2>
          {userEmail && <p><Mail size={16} /> <span>{userEmail}</span></p>}
        </div>
        {status && (
          <span className="account-status" data-active={status.toLowerCase() === 'active'}>
            <span aria-hidden="true" />{status}
          </span>
        )}
      </section>

      <div className="account-overview">
        <section className="portal-panel account-card" aria-labelledby="account-details-title">
          <h2 id="account-details-title" className="portal-heading">Account details</h2>
          <dl className="account-details">
            {accountDetails.map(({ label, value, icon: Icon }) => (
              <div key={label}>
                <dt><Icon size={17} /> {label}</dt>
                <dd>
                  <span>{value}</span>
                  {label === 'Account number' && accountNumber && (
                    <button type="button" className="account-copy" aria-label="Copy account number"
                      title="Copy account number" onClick={copyAccountNumber}>
                      <Copy size={16} />
                    </button>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <button type="button" className="account-link" onClick={() => navigate('help')}>
            <HelpCircle size={16} /> Get account help <ChevronRight size={15} />
          </button>
        </section>

        <section className="portal-panel account-card account-payment" aria-labelledby="account-payment-title">
          <div className="account-payment-top">
            <h2 id="account-payment-title" className="portal-heading">Last payment</h2>
            <span className="account-payment-icon"><CreditCard size={20} /></span>
          </div>
          <div className={`account-payment-amount${hasPayment ? '' : ' account-payment-unavailable'}`}>
            {hasPayment && hideAmounts ? <span aria-label="Amount hidden">••••••</span> : lastAmountPaid}
          </div>
          <p>{lastPaymentDate && lastPaymentDate !== 'Unavailable' ? lastPaymentDate : 'Payment date unavailable'}</p>
          <button type="button" className="account-payment-link" onClick={() => navigate('payment')}>
            View payments <ArrowUpRight size={17} />
          </button>
        </section>
      </div>

      <NotificationPreferences preferences={preferences} onSave={onSave} />
    </div>
  );
}
