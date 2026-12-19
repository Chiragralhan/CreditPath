import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CREDIT_EDUCATION_ITEMS } from '../../utils/creditScoreUtils.js';
import { Card } from '../ui/Card.jsx';

export function CreditEducationAccordion() {
  const [openId, setOpenId] = useState(CREDIT_EDUCATION_ITEMS[0].id);

  function toggle(id) {
    setOpenId((prev) => (prev === id ? null : id));
  }

  return (
    <Card className="space-y-3">
      <div className="border-b border-line/70 pb-3">
        <h2 className="text-base font-semibold tracking-tight text-ink">
          Understand how credit works
        </h2>
        <p className="mt-0.5 text-xs text-ink-secondary">
          Concise, unbiased answers to common questions about credit scores and reporting.
        </p>
      </div>

      <div className="divide-y divide-line/80">
        {CREDIT_EDUCATION_ITEMS.map((item) => {
          const isOpen = openId === item.id;
          const panelId = `credit-edu-panel-${item.id}`;
          const triggerId = `credit-edu-trigger-${item.id}`;

          return (
            <div key={item.id} className="py-1">
              <button
                id={triggerId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
                className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-sm font-medium text-ink hover:text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action rounded-md"
              >
                <span>{item.question}</span>
                {isOpen ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-ink-secondary" aria-hidden="true" />
                )}
              </button>

              {isOpen && (
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={triggerId}
                  className="pb-3 pr-6 text-xs leading-5 text-ink-secondary space-y-1.5"
                >
                  <p>{item.answer}</p>
                  {item.link && (
                    <Link
                      to={item.link.to}
                      className="inline-block font-medium text-action hover:text-forest hover:underline"
                    >
                      {item.link.label} →
                    </Link>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
