import { AssistantPanel } from "@/components/assistant-panel";
import { SearchForm } from "@/components/search-form";
import { Card, CardBody } from "@/components/ui/card";

export default function HomePage() {
  return (
    <div>
      <div className="mb-8 max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Find a room, book it in a minute.</h1>
        <p className="mt-2 text-slate-600">
          Search by date, time and group size, or just tell the assistant what you need. Either way you review a draft
          first, and nothing is booked until you confirm.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardBody className="p-6">
            <h2 className="mb-4 text-lg font-semibold text-slate-900">Search availability</h2>
            <SearchForm />
          </CardBody>
        </Card>
        <Card className="lg:col-span-2">
          <CardBody className="h-full p-6">
            <AssistantPanel />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
