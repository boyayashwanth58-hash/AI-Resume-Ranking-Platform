
// ========================================
// AMAZON COGNITO AUTHENTICATION
// ========================================

const COGNITO_CONFIG = {
    UserPoolId: "ap-south-1_KJt83eCNN",
    ClientId: "4rpp4aeco6o4onjtvvc7uaiq07"
};

const userPool = new AmazonCognitoIdentity.CognitoUserPool(
    COGNITO_CONFIG
);

// Get currently signed-in user
function getCurrentUser() {
    return userPool.getCurrentUser();
}

// Check whether the user has a valid session
function checkAuthentication(callback) {
    const user = getCurrentUser();

    if (!user) {
        callback(false);
        return;
    }

    user.getSession(function(error, session) {
        if (error || !session || !session.isValid()) {
            callback(false);
            return;
        }

        callback(true, user, session);
    });
}

// Logout
function logoutUser() {
    const user = getCurrentUser();

    if (user) {
        user.signOut();
    }

    window.location.replace("login.html");
}
