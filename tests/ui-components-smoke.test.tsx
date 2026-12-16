import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/lib/utils", () => ({
  cn: (...inputs: Array<string | false | null | undefined>) =>
    inputs.filter(Boolean).join(" "),
}));

vi.mock("@/app/components/MaadiLogo", () => ({
  default: () => null,
}));

import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "../components/ui/card";
import { Input } from "../components/ui/input";
import { Separator } from "../components/ui/separator";
import { PageHeroBanner } from "../app/dashboard/components/PageHeroBanner";

describe("UI primitives & shared banner SSR smoke tests", () => {
  it("renders Badge, Button, Card, Input, and Separator cleanly", () => {
    const html = renderToStaticMarkup(
      <Card>
        <CardHeader>
          <CardTitle>Saw Status</CardTitle>
          <CardDescription>MWS-01 live telemetry</CardDescription>
        </CardHeader>
        <CardContent>
          <Badge variant="default">Running</Badge>
          <Input placeholder="Enter stone name" />
          <Separator />
        </CardContent>
        <CardFooter>
          <Button variant="default">Save</Button>
        </CardFooter>
      </Card>
    );

    expect(html).toContain("Saw Status");
    expect(html).toContain("MWS-01 live telemetry");
    expect(html).toContain("Running");
    expect(html).toContain("Enter stone name");
    expect(html).toContain("Save");
  });

  it("renders PageHeroBanner with sectionTag, title, description, and badge", () => {
    const html = renderToStaticMarkup(
      <PageHeroBanner
        icon="factory"
        iconColorClass="text-secondary"
        sectionTag="PRODUCTION"
        title="WireCut OS"
        description="Multi-wire saw MES"
        badge={<span>Online</span>}
      />
    );

    expect(html).toContain("WireCut OS");
    expect(html).toContain("Multi-wire saw MES");
    expect(html).toContain("Online");
  });
});
