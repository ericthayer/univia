import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import type { ProfessionalResource } from '../../../types';
import { LISTING_CATEGORIES, credentialBadge, credentialBadgeLabel, reportListingHref, serviceLabel } from '../../../config/directoryConfig';
import Icon from '../../ui/Icon';
import { BezelCard } from '../../ui/BezelCard/BezelCard';
import { TonePill } from '../../ui/TonePill/TonePill';
import { srOnly } from '../../ui/srOnly';
import { iconCircleSx } from '../resourceStyles';

export interface ResourceCardProps {
  resource: ProfessionalResource;
  /** Stagger index for the mount reveal. */
  reveal?: number;
}

/** One vetted directory listing. Contact and Website render only when the listing has them. */
export function ResourceCard({ resource, reveal }: ResourceCardProps) {
  const titleId = `resource-${resource.id}-name`;
  const category = LISTING_CATEGORIES[resource.category];
  const services = resource.services.slice(0, 3);
  // The public directory returns only credentials an admin verified.
  const credentials = resource.credentials;
  const area = resource.location ?? (resource.remote ? 'Remote' : resource.service_states.join(', '));

  return (
    <BezelCard
      component="article"
      aria-labelledby={titleId}
      interactive
      reveal={reveal}
      sx={{ height: '100%', gap: 2 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, minWidth: 0 }}>
        <Box aria-hidden="true" sx={iconCircleSx(48)}>
          <Icon name={category?.icon ?? 'person'} />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography id={titleId} variant="h6" component="h3" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
            {resource.name}
          </Typography>
          {area && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
              {area}
            </Typography>
          )}
        </Box>
      </Box>

      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <TonePill>{category?.label ?? resource.category}</TonePill>
        {credentials.map((credential, index) => (
          <TonePill key={`${credential.kind}-${index}`} tone="success" dot>
            <Box component="span" aria-hidden="true">{credentialBadge(credential)}</Box>
            <Box component="span" sx={srOnly}>{credentialBadgeLabel(credential)}</Box>
          </TonePill>
        ))}
        {resource.pro_bono && <TonePill tone="success">Pro bono</TonePill>}
        {resource.pricing_note && <TonePill variant="outline">{resource.pricing_note}</TonePill>}
      </Box>

      {resource.description && (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
        >
          {resource.description}
        </Typography>
      )}

      {services.length > 0 && (
        <Box>
          <Typography variant="eyebrow" component="p" sx={{ mb: 1 }}>
            Services
          </Typography>
          <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
            {services.map((service) => (
              <TonePill key={service} variant="outline">
                {serviceLabel(service)}
              </TonePill>
            ))}
          </Box>
        </Box>
      )}

      {(resource.contact_email || resource.website) && (
        <Box sx={{ display: 'flex', gap: 1, mt: 'auto', pt: 1 }}>
          {resource.contact_email && (
            <Button
              variant="contained"
              fullWidth
              href={`mailto:${resource.contact_email}`}
              startIcon={<Icon name="email" />}
              sx={{ minHeight: 44 }}
            >
              Contact<Box component="span" sx={srOnly}>{` ${resource.name}`}</Box>
            </Button>
          )}
          {resource.website && (
            <Button
              variant="outlined"
              href={resource.website}
              target="_blank"
              rel="noopener noreferrer"
              startIcon={<Icon name="language" />}
              sx={{ minHeight: 44, flexShrink: 0 }}
            >
              Website
              <Box component="span" sx={srOnly}>{` for ${resource.name} (opens in a new tab)`}</Box>
            </Button>
          )}
        </Box>
      )}

      <Typography variant="caption" color="text.secondary" sx={{ mt: resource.contact_email || resource.website ? 0 : 'auto' }}>
        {/* Inline-flex with a 44px minimum keeps the caption look and gives touch a full-size target. */}
        <Link
          href={reportListingHref(resource.name)}
          color="inherit"
          sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}
        >
          Report this listing<Box component="span" sx={srOnly}>{`: ${resource.name}`}</Box>
        </Link>
      </Typography>
    </BezelCard>
  );
}
