import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MotionConfig } from 'framer-motion';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../App';
import { ThemeProvider } from '../../context/ThemeContext';
import { AuthProvider } from '../../context/AuthContext';
import { formatINR, formatISTDateTime } from '../../lib/format';
import {
  Avatar,
  AvatarStack,
  Button,
  Card,
  Input,
  Sheet,
  Skeleton,
  ToastProvider,
  useToast,
} from './index';

function ToastTester() {
  const { showToast } = useToast();
  return (
    <Button
      onClick={() =>
        showToast({
          message: 'Item saved',
          actionLabel: 'Undo',
          onAction: () => undefined,
        })
      }
    >
      Fire Toast
    </Button>
  );
}

describe('format helpers', () => {
  it('formats paise with Indian grouping and UTC to IST', () => {
    expect(formatINR(12345650)).toBe('₹1,23,456.50');
    expect(() => formatINR(12.3)).toThrow(RangeError);
    expect(formatISTDateTime('2026-12-08T05:50:00Z')).toContain('11:20 AM IST');
  });
});

describe('Design system primitives', () => {
  it('renders Button, Card, Input, Avatar, Skeleton, Sheet, and Toast cleanly', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    render(
      <MotionConfig reducedMotion="always">
        <ToastProvider>
          <Card variant="hero">
            <Button variant="primary">Save</Button>
            <Input label="Description" error="Required field" />
            <Avatar name="Aarav Mehta" />
            <AvatarStack names={['A', 'B', 'C', 'D', 'E']} />
            <Skeleton className="h-4 w-20" />
            <ToastTester />
            <Sheet open onClose={onClose} title="Test Sheet">
              <p>Sheet content</p>
            </Sheet>
          </Card>
        </ToastProvider>
      </MotionConfig>
    );

    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.getByLabelText('Description')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Required field');
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Fire Toast' }));
    expect(screen.getByRole('status')).toHaveTextContent('Item saved');
  });

  it('validates Zod form and switches System / Light / Dark themes on FoundationPage', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          status: 'ok',
          service: 'splitit-api',
          version: '0.1.0',
          environment: 'test',
          supabase_configured: false,
          database: 'connected',
          dialect: 'sqlite',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <ThemeProvider>
        <MotionConfig reducedMotion="always">
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <ToastProvider>
                <MemoryRouter initialEntries={['/foundation']}>
                  <AppRoutes />
                </MemoryRouter>
              </ToastProvider>
            </AuthProvider>
          </QueryClientProvider>
        </MotionConfig>
      </ThemeProvider>
    );

    await user.click(
      await screen.findByRole('button', { name: 'Switch theme to Light' })
    );
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');

    await user.click(screen.getByRole('button', { name: 'Switch theme to Dark' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');

    await user.click(screen.getByRole('button', { name: /Validate & Preview Toast/i }));
    expect(await screen.findByText('Enter at least 2 characters')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Expense description'), 'Cutting Chai');
    await user.type(screen.getByLabelText('Amount (₹)'), '45.50');
    await user.click(screen.getByRole('button', { name: /Validate & Preview Toast/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'Validated "Cutting Chai" (₹45.50)'
      );
    });

    vi.restoreAllMocks();
  });
});
