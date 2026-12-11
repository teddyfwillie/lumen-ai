"use client";

import { useEffect } from "react";
import { Plus, Search } from "lucide-react";

import { Brand } from "@/components/auth/brand";
import { UserMenu, type UserMenuUser } from "@/components/notebooks/user-menu";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";

type NotebooksHeaderProps = {
  user: UserMenuUser;
  query: string;
  onQueryChange: (value: string) => void;
  onCreateNotebook: () => void;
};

export function NotebooksHeader({
  user,
  query,
  onQueryChange,
  onCreateNotebook,
}: NotebooksHeaderProps) {
  // Quick focus for the shelf search, matching the Kbd hint.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("notebook-search")?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/65">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3 sm:px-6 lg:px-8">
        <Brand href="/notebooks" className="shrink-0" />

        <div className="order-3 w-full md:order-none md:ml-auto md:w-72 lg:w-80">
          <label htmlFor="notebook-search" className="sr-only">
            Search notebooks
          </label>
          <InputGroup className="bg-background/60">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              id="notebook-search"
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Search notebooks…"
              autoComplete="off"
              spellCheck={false}
            />
            <InputGroupAddon align="inline-end" className="hidden sm:flex">
              <Kbd>⌘K</Kbd>
            </InputGroupAddon>
          </InputGroup>
        </div>

        <div className="ml-auto flex items-center gap-2 md:ml-0">
          <Button
            type="button"
            size="sm"
            onClick={onCreateNotebook}
            className="gap-1.5"
          >
            <Plus className="size-4" />
            <span>Create notebook</span>
          </Button>
          <UserMenu user={user} />
        </div>
      </div>
    </header>
  );
}
