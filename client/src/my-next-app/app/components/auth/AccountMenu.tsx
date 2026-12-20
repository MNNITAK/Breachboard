'use client';

import { UserButton } from '@clerk/nextjs';
import { Bot } from 'lucide-react';
import { useAiPreference } from '../../config/aiPreference';

const signInEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

/** The signed-in user's avatar menu (sign out, profile, AI on/off). Hidden when sign-in is off. */
export function AccountMenu() {
  if (!signInEnabled) return null;
  return <SignedInMenu />;
}

function SignedInMenu() {
  const { preference, save } = useAiPreference();
  return (
    <UserButton>
      <UserButton.MenuItems>
        <UserButton.Action
          label={preference.disabled ? 'Turn AI features on' : 'Turn AI features off'}
          labelIcon={<Bot className="h-4 w-4" />}
          onClick={() => {
            void save({ consent: preference.consent, disabled: !preference.disabled });
          }}
        />
        <UserButton.Link label="Privacy and your data" labelIcon={<Bot className="h-4 w-4" />} href="/privacy" />
      </UserButton.MenuItems>
    </UserButton>
  );
}
