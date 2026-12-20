public class VerbatimQuoteRuns
{
    // After "@", only the first quote opens the string. Each following pair is an escaped quote.
    string leading = @"""Hello"" she said"; string afterLeading = "first"; // after leading

    string dollarAt = $@"""{name}"" said"; string afterDollarAt = "second"; // after dollar-at

    string atDollar = @$"""{name}"" said"; string afterAtDollar = "third"; // after at-dollar

    string twoPairs = @"""""twice"""""; string afterTwoPairs = "fourth"; // after two pairs

    string empty = @""; string afterEmpty = "fifth"; // after empty

    string oneQuote = @""""; string afterOneQuote = "sixth"; // after one quote

    string interpolatedQuote = $@""""; string afterInterpolatedQuote = "seventh"; // after interpolated quote

    // Without "@", three or more quotes still open a raw string.
    string raw = """say "hello" now"""; string afterRaw = "eighth"; // after raw

    string interpolatedRaw = $"""say "{name}" now"""; string afterInterpolatedRaw = "ninth"; // after interpolated raw
}
