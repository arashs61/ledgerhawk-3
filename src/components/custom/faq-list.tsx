// @polsia:user-owned — FAQ accordion for the home page. Radix accordion is a
// client primitive, so this subcomponent opts into 'use client' while the
// surrounding page stays a Server Component (preserves the metadata export).

'use client';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export function FaqList({ items }: { items: readonly FaqItem[] }) {
  return (
    <Accordion type="single" collapsible className="w-full">
      {items.map((item) => (
        <AccordionItem key={item.id} value={item.id} className="border-border">
          <AccordionTrigger className="text-left font-display text-base font-medium text-foreground hover:no-underline hover:text-foreground/90">
            {item.question}
          </AccordionTrigger>
          <AccordionContent className="text-base text-muted-foreground">
            {item.answer}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
