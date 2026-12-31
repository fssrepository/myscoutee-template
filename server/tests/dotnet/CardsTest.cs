using Microsoft.AspNetCore.Http;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace MyScoutee.Template.Tests;

[TestClass]
public sealed class CardsTest
{
    [TestMethod]
    public void CardQueryBounds()
    {
        foreach (var (page, size) in new[] { (-1, 12), (1001, 12), (0, 0), (0, 51) })
        {
            var error = Assert.ThrowsExactly<BadHttpRequestException>(() => Cards.PageOffset(page, size));
            Assert.AreEqual(400, error.StatusCode);
        }
        Assert.AreEqual(0, Cards.PageOffset(0, 1));
        Assert.AreEqual(50000, Cards.PageOffset(1000, 50));
    }
}
