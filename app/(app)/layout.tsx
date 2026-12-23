import { AppShell } from "@/components/AppShell";
import { StoreProvider } from "@/lib/store";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <StoreProvider>
      {/* Phone-width column. On desktop it simply sits centred. */}
      <div className="relative mx-auto min-h-dvh w-full max-w-[430px]">
        <AppShell>{children}</AppShell>
      </div>
    </StoreProvider>
  );
}
