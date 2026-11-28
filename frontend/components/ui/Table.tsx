import { cn } from "@/lib/utils";

/** Thin styled wrappers; the scroll container makes wide tables usable on phones. */
export function Table({ className, ...rest }: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="overflow-x-auto scroll-thin">
      <table className={cn("w-full min-w-[720px] border-collapse text-sm", className)} {...rest} />
    </div>
  );
}
export const Th = ({ className, ...rest }: React.ThHTMLAttributes<HTMLTableCellElement>) => (
  <th scope="col" className={cn("border-b border-line px-4 py-2.5 text-left text-xs font-medium text-muted", className)} {...rest} />
);
export const Td = ({ className, ...rest }: React.TdHTMLAttributes<HTMLTableCellElement>) => (
  <td className={cn("border-b border-line/70 px-4 py-3 align-middle", className)} {...rest} />
);
