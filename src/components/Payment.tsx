import { ArrowDown, ArrowUpRight, CalendarDays, CreditCard, Receipt } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import PaymentArrangement from './PaymentArrangement';
import { currency } from '../utils/portalFormat';
import '../styles/paymentsPage.css';

interface PaymentProps {
  accountNumber: string;
  holder: string;
  balance: number | null;
  lastPayment: number | null;
  paidOn: string;
  openPlan: boolean;
}

const billingMonth = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', timeZone: 'Africa/Johannesburg' });
const dueDateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Johannesburg' });

export default function Payment({ accountNumber, holder, balance, lastPayment, paidOn, openPlan }: PaymentProps) {
  const navigate = useNavigate();
  const [year, month] = billingMonth.format(new Date()).split('-').map(Number);
  const due = dueDateFormat.format(new Date(Date.UTC(year, month, 0, 10)));
  const hasBalance = balance !== null && Number.isFinite(balance);
  const canPay = hasBalance && balance > 0 && !!holder && !!accountNumber;

  function reviewPayment() {
    if (!canPay) return;
    const parts = [accountNumber, holder, balance.toFixed(2)].map(encodeURIComponent);
    navigate('/yebopay-payment/' + parts.join('/'));
  }

  const overview = (
    <div className="payments-overview">
      <section className="payment-balance" aria-labelledby="payment-balance-label">
        <span className="payment-balance-icon"><CreditCard size={21} aria-hidden="true" /></span>
        <h2 id="payment-balance-label">{hasBalance && balance < 0 ? 'Credit balance' : 'Outstanding balance'}</h2>
        <p className="payment-amount">{currency(balance !== null ? Math.abs(balance) : null)}</p>
        {hasBalance && (
          <p className="payment-due">
            <CalendarDays size={16} aria-hidden="true" />
            {balance > 0 ? 'Due ' + due : 'No payment due'}
          </p>
        )}
        <div className="payment-balance-actions">
          <button type="button" className="payment-review" onClick={reviewPayment} disabled={!canPay}>
            Review payment <ArrowUpRight size={17} aria-hidden="true" />
          </button>
          <a className="payment-arrangements-link" href="#payment-arrangements">
            View arrangements <ArrowDown size={15} aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="payment-panel payment-account" aria-labelledby="payment-account-label">
        <div className="payment-account-header">
          <h2 id="payment-account-label">Account details</h2>
          <span className="payment-tile"><Receipt size={20} aria-hidden="true" /></span>
        </div>
        <dl>
          <div><dt>Account holder</dt><dd>{holder || 'Unavailable'}</dd></div>
          <div><dt>Account number</dt><dd>{accountNumber || 'Not linked'}</dd></div>
          <div className="payment-account-last">
            <dt>Last payment{paidOn !== 'Unavailable' && paidOn && <span>{paidOn}</span>}</dt>
            <dd>{currency(lastPayment)}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
  const arrangements = <PaymentArrangement accountNumber={accountNumber} balance={balance} initiallyOpen={openPlan} />;

  return (
    <div className="payments-page">
      {openPlan ? arrangements : overview}
      {openPlan ? overview : arrangements}
    </div>
  );
}
