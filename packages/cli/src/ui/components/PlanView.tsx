/**
 * PlanView: shows a plan with steps, risks, and approval actions.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';
import type { Plan } from '@duet/core/agent/index.js';

export interface PlanViewProps {
  plan: Plan;
  onApprove?: () => void;
  onEdit?: (stepId: string) => void;
  onReject?: () => void;
}

const riskColor = (risk: 'low' | 'medium' | 'high', theme: ReturnType<typeof getTheme>): string => {
  switch (risk) {
    case 'low':
      return theme.palette.success;
    case 'medium':
      return theme.palette.warning;
    case 'high':
      return theme.palette.error;
  }
};

export const PlanView: React.FC<PlanViewProps> = ({ plan, onApprove, onEdit, onReject }) => {
  const theme = getTheme('duet');
  return (
    <Box flexDirection="column" paddingX={1} borderStyle="round" borderColor={theme.palette.brand} marginY={1}>
      <Box>
        <Text color={theme.palette.brand} bold>
          Plan: {plan.goal}
        </Text>
      </Box>
      <Box>
        <Text color={theme.palette.textMuted} italic>
          {plan.rationale}
        </Text>
      </Box>
      <Box flexDirection="column" marginTop={1}>
        {plan.steps.map((s, i) => (
          <Box key={s.id} flexDirection="column" marginY={0}>
            <Box>
              <Text bold>
                {i + 1}. {s.title}
              </Text>
              <Text color={riskColor(s.risk, theme)}> ({s.risk})</Text>
            </Box>
            <Box marginLeft={2}>
              <Text color={theme.palette.textMuted}>{s.detail}</Text>
            </Box>
            {s.files.length > 0 ? (
              <Box marginLeft={2}>
                <Text color={theme.palette.textDim}>files: {s.files.join(', ')}</Text>
              </Box>
            ) : null}
          </Box>
        ))}
      </Box>
      <Box marginTop={1}>
        <Text color={theme.palette.textDim}>
          [a]pprove · [e]dit · [r]eject
        </Text>
      </Box>
    </Box>
  );
};
