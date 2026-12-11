"use client";

import {
  CreditCard,
  LogOut,
  Megaphone,
  Settings,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { useSignOut } from "@/hooks/use-sign-out";
import { cn } from "@/lib/utils";

function getInitials(name: string) {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U"
  );
}

export type UserMenuUser = {
  name: string;
  email: string;
  image: string | null;
};

const comingSoon = (label: string) => () =>
  toast(`${label} is coming soon.`, {
    description: "This area is part of an upcoming milestone.",
  });

export function UserMenu({
  user,
  className,
}: {
  user: UserMenuUser;
  className?: string;
}) {
  const { isPending, signOut } = useSignOut();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Open account menu"
        className={cn(
          "rounded-full outline-none transition focus-visible:ring-3 focus-visible:ring-ring/50",
          className,
        )}
      >
        <Avatar className="size-9">
          {user.image ? (
            <AvatarImage src={user.image} alt={user.name} />
          ) : null}
          <AvatarFallback className="bg-gradient-to-br from-violet-500 via-indigo-500 to-sky-500 text-xs font-semibold text-white">
            {getInitials(user.name)}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64">
        <div className="flex items-center gap-3 px-2 py-2">
          <Avatar className="size-9">
            {user.image ? (
              <AvatarImage src={user.image} alt={user.name} />
            ) : null}
            <AvatarFallback className="bg-gradient-to-br from-violet-500 via-indigo-500 to-sky-500 text-xs font-semibold text-white">
              {getInitials(user.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {user.email}
            </p>
          </div>
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={comingSoon("Settings")}>
          <Settings />
          Settings
        </DropdownMenuItem>
        <DropdownMenuItem onClick={comingSoon("Pricing & Billing")}>
          <CreditCard />
          Pricing &amp; Billing
        </DropdownMenuItem>
        <DropdownMenuItem onClick={comingSoon("What's New")}>
          <Megaphone />
          What&apos;s New
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          variant="destructive"
          disabled={isPending}
          onClick={signOut}
        >
          {isPending ? <Spinner /> : <LogOut />}
          Sign out
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <p className="flex items-center gap-1.5 px-2 py-1.5 text-[11px] text-muted-foreground">
          <Sparkles className="size-3 text-violet-500" />
          Lumen AI · Free plan
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
