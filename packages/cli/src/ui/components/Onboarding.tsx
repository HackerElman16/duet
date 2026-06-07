/**
 * Onboarding: first-run wizard. Asks for API keys, default model, theme.
 */

import React, { useState } from 'react';
import { Box, Text, useInput } from 'ink';
import TextInput from 'ink-text-input';
import { getTheme } from '../theme/index.js';

export interface OnboardingResult {
  anthropicKey?: string;
  geminiKey?: string;
  defaultProvider: 'anthropic' | 'gemini';
  defaultModel: string;
  theme: 'duet' | 'dark' | 'light' | 'high-contrast';
}

export interface OnboardingProps {
  onComplete: (result: OnboardingResult) => void;
}

type Step = 'anthropic' | 'gemini' | 'provider' | 'model' | 'theme' | 'done';

const STEPS: Step[] = ['anthropic', 'gemini', 'provider', 'model', 'theme'];

export const Onboarding: React.FC<OnboardingProps> = ({ onComplete }) => {
  const theme = getTheme('duet');
  const [step, setStep] = useState<Step>('anthropic');
  const [anthropicKey, setAnthropicKey] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [provider, setProvider] = useState<'anthropic' | 'gemini'>('anthropic');
  const [model, setModel] = useState('claude-sonnet-4-6');
  const [themeName, setThemeName] = useState<'duet' | 'dark' | 'light' | 'high-contrast'>('duet');

  const next = (): void => {
    const i = STEPS.indexOf(step);
    if (i === STEPS.length - 1) {
      onComplete({ anthropicKey, geminiKey, defaultProvider: provider, defaultModel: model, theme: themeName });
    } else {
      setStep(STEPS[i + 1]!);
    }
  };

  return (
    <Box flexDirection="column" paddingX={2} marginY={1} borderStyle="round" borderColor={theme.palette.brand}>
      <Box>
        <Text color={theme.palette.brand} bold>
          Welcome to Duet
        </Text>
      </Box>
      <Box marginTop={1}>
        <Text dimColor>
          {STEPS.indexOf(step) + 1}/{STEPS.length}: </Text>
        {step === 'anthropic' ? (
          <Text>Enter your Anthropic API key (leave empty to skip):</Text>
        ) : step === 'gemini' ? (
          <Text>Enter your Google Gemini API key (leave empty to skip):</Text>
        ) : step === 'provider' ? (
          <Text>Default provider: anthropic / gemini</Text>
        ) : step === 'model' ? (
          <Text>Default model:</Text>
        ) : (
          <Text>Theme: duet / dark / light / high-contrast</Text>
        )}
      </Box>
      <Box marginTop={1}>
        {step === 'anthropic' ? (
          <TextInput value={anthropicKey} onChange={setAnthropicKey} onSubmit={next} mask="*" placeholder="sk-ant-..." />
        ) : step === 'gemini' ? (
          <TextInput value={geminiKey} onChange={setGeminiKey} onSubmit={next} placeholder="AIza..." />
        ) : step === 'provider' ? (
          <TextInput value={provider} onChange={(v) => setProvider(v as 'anthropic' | 'gemini')} onSubmit={next} />
        ) : step === 'model' ? (
          <TextInput value={model} onChange={setModel} onSubmit={next} />
        ) : (
          <TextInput value={themeName} onChange={(v) => setThemeName(v as 'duet' | 'dark' | 'light' | 'high-contrast')} onSubmit={next} />
        )}
      </Box>
      <Box marginTop={1}>
        <Text dimColor>Press Enter to continue</Text>
      </Box>
    </Box>
  );
};
