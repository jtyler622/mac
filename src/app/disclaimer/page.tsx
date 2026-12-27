import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";

export const metadata: Metadata = { title: "Terpene & Strain Disclaimer | Let's Sesh" };

// Worded with "may", "reported" and "according to" on purpose: this page makes no claims of its
// own (JT, 2026-12-26). Quotes were checked against each source on that date.
export default function DisclaimerPage() {
  return (
    <LegalPage title="Terpene & Strain Disclaimer" updated="December 26, 2026">
      <p>
        The terpene, strain and effect information on Let&apos;s Sesh is provided for general informational and
        personal journaling purposes only. It should not be relied on as a statement of fact about any particular
        product, or about how any product may affect you.
      </p>

      <h2>Terpene percentages</h2>
      <p>
        Published research indicates that cannabis strains may contain different terpenes in different percentages. For
        this reason, certain terpenes may be highlighted more prominently on some strains than on others. Highlighted
        terpenes may be based on member entries, third-party lab data or general references, and may not reflect the
        contents of the product you have.
      </p>
      <p>
        Terpene content may also vary by grower, harvest, batch, storage and testing method, and products sold under the
        same strain name may differ. Where available, please refer to the product&apos;s label and its certificate of
        analysis (lab report).
      </p>

      <h2>Effects and feelings</h2>
      <p>
        Any effect or feeling associated with a terpene or strain reflects general references, member reports or both. It
        is not a promise or prediction of results. Research in this area is ongoing, and individual experiences may vary.
      </p>

      <h2>No medical claims</h2>
      <p>
        Nothing on Let&apos;s Sesh is medical advice, or is intended to diagnose, treat, cure or prevent any disease. These
        statements have not been evaluated by the U.S. Food and Drug Administration. Please consult a licensed healthcare
        provider with any health questions, including before using cannabis.
      </p>

      <h2>References</h2>
      <p>The following publications are provided for reference:</p>
      <ul>
        <li>
          Smith et al., &quot;The phytochemical diversity of commercial Cannabis in the United States,&quot;{" "}
          <a href="https://doi.org/10.1371/journal.pone.0267498" target="_blank" rel="noopener noreferrer">PLOS ONE (2022)</a>,
          which reported that &quot;commercial labels do not consistently align with the observed chemical diversity.&quot;
        </li>
        <li>
          Sommano et al., &quot;The Cannabis Terpenes,&quot;{" "}
          <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC7763918/" target="_blank" rel="noopener noreferrer">Molecules (2020)</a>,
          which describes terpenes as &quot;responsible for the aroma characteristics of cannabis.&quot;
        </li>
        <li>
          New York State Department of Health,{" "}
          <a href="https://www.health.ny.gov/community/cannabis/key_terms.htm" target="_blank" rel="noopener noreferrer">Cannabis Key Terms</a>,
          which states that &quot;a strain&apos;s characteristics often vary greatly from grower to grower.&quot;
        </li>
      </ul>
      <p>
        These sources are independent of Let&apos;s Sesh. Their inclusion does not imply any affiliation with, or
        endorsement of, Let&apos;s Sesh. See also our <Link href="/termsofservice">Terms of Service</Link>.
      </p>
    </LegalPage>
  );
}
