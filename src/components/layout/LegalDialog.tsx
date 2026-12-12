import { Dialog, DialogTitle, DialogContent, DialogActions, Button } from '@mui/material';
  import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

interface LegalDialogProps {
  open: boolean;
  title: 'Terms' | 'Privacy';
  onClose: () => void;
}

export default function LegalDialog({ open, title, onClose }: LegalDialogProps) {
    const theme = useTheme();
    const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  
  // Public beta wording, written in plain language. Not yet reviewed by an
  // attorney; replace after that review (see the launch checklist).
  const termsContent = `TERMS OF SERVICE (PUBLIC BETA)
Last updated November 30, 2026

1. WHO WE ARE
Univia (univia.help) is operated by Eric Thayer as a sole proprietor ("Univia", "we", "us"). By creating an account or using Univia you agree to these terms. If you do not agree, do not use the service.

2. PUBLIC BETA
Univia is in public beta. Features can change, break or be removed, and data can be lost. Keep your own copies of anything important. Every plan is free during the beta; we will tell you before anything you use starts to cost money, and nothing is charged without your agreement.

3. WHAT UNIVIA IS AND IS NOT
Univia runs automated accessibility checks, explains the results, and helps you read and organize accessibility demand letters. Automated checks find some accessibility issues, not all of them. Nothing in Univia is legal advice, a legal opinion, or a determination that a site complies with the ADA, WCAG or any other law or standard, and using Univia does not protect you from claims. Talk to a licensed attorney about any legal matter.

4. YOUR ACCOUNT AND YOUR CONTENT
Keep your sign-in details private; you are responsible for activity on your account. You keep ownership of what you upload (for example letters and documents) and of the sites you add. You give us permission to store and process that content only to run the service for you. Only upload documents you have the right to share, and only scan sites you own or are allowed to test.

5. ACCEPTABLE USE
Do not use Univia to break the law, to scan or overload sites without permission, to get around plan limits, to access other people's data, or to interfere with the service. We may limit, suspend or close accounts that do.

6. FREE PLANS AND PROMOTIONS
Free plans (Education, Nonprofit & School) and promotional plans (such as the Advent 2026 free year) last for the period shown when you get them. They are personal to your account, cannot be transferred or exchanged for money, and move back to the Free plan when they end. We may end a free or promotional plan that was obtained by breaking these terms.

7. NO WARRANTY
Univia is provided "as is" and "as available", without warranties of any kind, including accuracy, fitness for a particular purpose or uninterrupted availability.

8. LIMITATION OF LIABILITY
To the extent the law allows, Univia is not liable for indirect, incidental or consequential damages, lost profits, lost data, or any legal claims made against you, and our total liability is limited to the amount you paid us in the 12 months before the claim (during the free beta, that is zero).

9. ENDING YOUR ACCOUNT
You can stop using Univia at any time and ask us to delete your account by emailing hello@univia.help. We may end the beta or close the service with reasonable notice by email.

10. CHANGES
We may update these terms. If a change is significant we will tell you by email or in the app before it takes effect.

11. CONTACT
hello@univia.help
`;

  const privacyContent = `PRIVACY POLICY (PUBLIC BETA)
Last updated December 12, 2026

1. WHO WE ARE
Univia (univia.help) is operated by Eric Thayer as a sole proprietor. This policy explains what we collect, why, and who processes it for us.

2. WHAT WE COLLECT
- Account details: email address, name, and sign-in information from Google or GitHub if you use them.
- What you add: websites and pages you audit or monitor, documents and letters you upload, notes and fix-tracker entries.
- What we produce for you: audit and scan results, letter analyses, remediation records and statements.
- Basic technical data: log entries our hosting providers keep (such as IP address, browser and time of request) for security and troubleshooting.
We do not use advertising or analytics trackers, and we do not sell or rent personal information.

3. HOW WE USE IT
To run Univia for you: sign you in, run audits and scheduled scans, analyze documents you upload, send the emails you asked for (such as scan alerts and plan notices), enforce plan limits, keep the service secure, and answer your questions.

4. WHO PROCESSES IT FOR US
- Supabase: database, file storage, sign-in and server functions.
- Netlify: hosting of the web app.
- Google: the Gemini API analyzes documents you upload, and PageSpeed Insights runs website audits. Google sign-in if you use it.
- GitHub: sign-in if you use it.
- Resend: sending email.
These providers process data on our behalf to provide their services.

5. HOW LONG WE KEEP IT
We keep your account data while your account is open. When you ask us to delete your account, we delete it and the content tied to it, except where we must keep something to meet a legal obligation. If you use Univia as a guest (without an account), the letters and files you upload and the audits you run are deleted automatically 30 days after you create them, and a guest session left unused for 30 days is deleted too; create an account before then to keep them. Provider logs and backups are kept for the providers' standard periods.

6. YOUR CHOICES AND RIGHTS
You can see and change your details in Account Settings, turn off scan alert emails from any alert, and ask us for a copy of your data, a correction, or deletion of your account by emailing hello@univia.help. We answer within 30 days.

7. SECURITY
Data is encrypted in transit, and access to each account's data is restricted to that account, except a letter analysis you choose to share with a share link (which you can revoke). No system is perfectly secure; tell us at hello@univia.help if you find a problem.

8. CHILDREN
Univia is not meant for children under 13, and we do not knowingly collect their information.

9. CHANGES
We may update this policy. If a change is significant we will tell you by email or in the app before it takes effect.

10. CONTACT
hello@univia.help
`;

  const content = title === 'Terms' ? termsContent : privacyContent;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth={fullScreen}
      maxWidth="sm"
    >
      <DialogTitle
        sx={{
          fontSize: '1.25rem',
          borderBottom: '1px solid var(--mui-palette-divider)',
          '[data-color-scheme="dark"] &': {
            borderBottom: '1px solid var(--mui-palette-grey-700)',
          }
        }}
      >
        {title}
      </DialogTitle>
      <DialogContent
        sx={{
          py: 3,
          '& p': {
            mb: 2,
            lineHeight: 1.8,
            fontSize: '0.875rem',
          },
        }}
      >
        {content.split('\n\n').map((paragraph, index) => (
          <p key={index} style={{ whiteSpace: 'pre-wrap' }}>
            {paragraph}
          </p>
        ))}
      </DialogContent>
      <DialogActions
        sx={{
          py: 2,
          px: 3,
          borderTop: '1px solid var(--mui-palette-divider)',
          '[data-color-scheme="dark"] &': {
            borderTop: '1px solid var(--mui-palette-grey-700)',
          }
        }}
      >
        <Button
          onClick={onClose}
          variant="contained"
        >
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
