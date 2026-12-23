import { redirect } from 'next/navigation';
import { currentAdmin } from '@/lib/admin/session';
import AuthFrame from '../AuthFrame';
import ForgotForm from './ForgotForm';

export default async function ForgotPage() {
  if (await currentAdmin().catch(() => null)) redirect('/admin');
  return (
    <AuthFrame>
      <ForgotForm />
    </AuthFrame>
  );
}
