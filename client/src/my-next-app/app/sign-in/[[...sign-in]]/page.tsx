import { SignIn } from '@clerk/nextjs';
import { AuthShell, lightClerkAppearance } from '../../components/auth/AuthShell';

export default function SignInPage() {
  return (
    <AuthShell>
      <SignIn appearance={lightClerkAppearance} />
    </AuthShell>
  );
}
