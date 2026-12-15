import { cn } from '@/src/lib/utils';
import * as Slot from '@rn-primitives/slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { Platform, Text as RNText, type Role } from 'react-native';

const textVariants = cva(
  cn(
    'text-foreground text-base',
    Platform.select({
      web: 'select-text',
    })
  ),
  {
    variants: {
      variant: {
        default: '',
        h1: cn(
          'text-center text-4xl font-extrabold tracking-tight',
          Platform.select({ web: 'scroll-m-20 text-balance' })
        ),
        h2: cn(
          'border-border border-b pb-2 text-3xl font-semibold tracking-tight',
          Platform.select({ web: 'scroll-m-20 first:mt-0' })
        ),
        h3: cn('text-2xl font-semibold tracking-tight', Platform.select({ web: 'scroll-m-20' })),
        h4: cn('text-xl font-semibold tracking-tight', Platform.select({ web: 'scroll-m-20' })),
        p: 'mt-3 leading-7 sm:mt-6',
        blockquote: 'mt-4 border-l-2 pl-3 italic sm:mt-6 sm:pl-6',
        code: cn(
          'bg-muted relative rounded px-[0.3rem] py-[0.2rem] font-mono text-sm font-semibold'
        ),
        lead: 'text-muted-foreground text-xl',
        large: 'text-lg font-semibold',
        small: 'text-sm font-medium leading-none',
        muted: 'text-muted-foreground text-sm',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

type TextVariantProps = VariantProps<typeof textVariants>;

type TextVariant = NonNullable<TextVariantProps['variant']>;

const ROLE: Partial<Record<TextVariant, Role>> = {
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  blockquote: Platform.select({ web: 'blockquote' as Role }),
  code: Platform.select({ web: 'code' as Role }),
};

const ARIA_LEVEL: Partial<Record<TextVariant, string>> = {
  h1: '1',
  h2: '2',
  h3: '3',
  h4: '4',
};

const TextClassContext = React.createContext<string | undefined>(undefined);

/**
 * Vrai dans un conteneur à hauteur fixe (bouton…) : le libellé doit rester sur
 * UNE ligne et rétrécir s'il manque de place, au lieu de passer à la ligne —
 * la 2e ligne serait coupée par le conteneur (« Se connecter » → « Se »).
 */
const TextSingleLineFitContext = React.createContext(false);

/**
 * Grossissement maximal lié au réglage « Taille de police » du téléphone.
 * Au-delà, les mises en page à hauteur fixe (boutons, onglets, pastilles)
 * débordent et le texte est coupé sur certains Android.
 */
const MAX_FONT_SIZE_MULTIPLIER = 1.15;

function Text({
  className,
  asChild = false,
  variant = 'default',
  ...props
}: React.ComponentProps<typeof RNText> &
  TextVariantProps &
  React.RefAttributes<RNText> & {
    asChild?: boolean;
  }) {
  const textClass = React.useContext(TextClassContext);
  const singleLineFit = React.useContext(TextSingleLineFitContext);
  const Component = asChild ? Slot.Text : RNText;
  return (
    <Component
      className={cn(
        textVariants({ variant }),
        textClass,
        singleLineFit && "shrink text-center",
        className,
      )}
      role={variant ? ROLE[variant] : undefined}
      aria-level={variant ? ARIA_LEVEL[variant] : undefined}
      maxFontSizeMultiplier={MAX_FONT_SIZE_MULTIPLIER}
      // Android : la césure « highQuality » mesure parfois le texte plus étroit
      // qu'il n'est dessiné (polices constructeur, graisses 600/700) et renvoie
      // le dernier mot à la ligne. « simple » mesure et dessine pareil.
      textBreakStrategy="simple"
      {...(singleLineFit
        ? {
            numberOfLines: 1,
            adjustsFontSizeToFit: true,
            minimumFontScale: 0.7,
          }
        : null)}
      {...props}
    />
  );
}

/**
 * Text React Native « brut » (aucune classe par défaut) avec les mêmes
 * protections Android que `Text` : à utiliser à la place de l'import direct
 * de `Text` depuis "react-native".
 */
function BaseText(
  props: React.ComponentProps<typeof RNText> & React.RefAttributes<RNText>,
) {
  return (
    <RNText
      maxFontSizeMultiplier={MAX_FONT_SIZE_MULTIPLIER}
      textBreakStrategy="simple"
      {...props}
    />
  );
}

export {
  BaseText,
  MAX_FONT_SIZE_MULTIPLIER,
  Text,
  TextClassContext,
  TextSingleLineFitContext,
};
