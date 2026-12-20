import { SignUp } from '@clerk/nextjs';
import { AuthShell, lightClerkAppearance } from '../../components/auth/AuthShell';

export default function SignUpPage() {
  return (
    <AuthShell>
      <SignUp appearance={lightClerkAppearance} />
    </AuthShell>
  );
}
