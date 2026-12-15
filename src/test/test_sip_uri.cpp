/**
 * Tests for the SIP URI host/port helpers used to build NAT dialog routes.
 *
 * Regression: an IPv6 address was concatenated without brackets, producing
 * the invalid route "sip:::1:5099" instead of "sip:[::1]:5099".
 */

#include <iostream>
#include <string>
#include <vector>

#include "../sip-uri.hpp"

using namespace std;
using namespace drachtio;

struct TestCase {
    string description;
    string actual;
    string expected;
};

int main() {
    vector<TestCase> testCases = {
        {"IPv4 NAT route", natRouteUri("sip", "127.0.0.1", "5099"), "sip:127.0.0.1:5099"},
        {"IPv6 NAT route", natRouteUri("sip", "::1", "5099"), "sip:[::1]:5099"},
        {"Already bracketed IPv6 host is not double bracketed", natRouteUri("sip", "[::1]", "5099"), "sip:[::1]:5099"},
        {"TLS IPv6 NAT route", natRouteUri("sips", "::1", "5061"), "sips:[::1]:5061"},
        {"bareHost strips brackets", bareHost("[::1]"), "::1"},
        {"bareHost leaves bare IPv6 alone", bareHost("::1"), "::1"},
        {"bareHost leaves IPv4 alone", bareHost("127.0.0.1"), "127.0.0.1"},
        {"formatHostPort IPv4", formatHostPort("127.0.0.1", "5099"), "127.0.0.1:5099"},
    };

    int passed = 0;
    int failed = 0;

    cout << "Testing SIP URI host/port helpers" << endl;
    cout << "=================================" << endl;

    for (const auto& tc : testCases) {
        bool testPassed = (tc.actual == tc.expected);
        if (testPassed) {
            passed++;
            cout << "[PASS] " << tc.description << endl;
        } else {
            failed++;
            cout << "[FAIL] " << tc.description << ": got \"" << tc.actual
                 << "\", expected \"" << tc.expected << "\"" << endl;
        }
    }

    cout << endl << "Results: " << passed << " passed, " << failed << " failed" << endl;

    return (failed > 0) ? 1 : 0;
}
